'use strict';
require('dotenv').config();

const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const config = require('./config/default');
const logger = require('./src/logger');
const store = require('./src/database');
const { loadCommands } = require('./src/handlers/commandHandler');
const { loadEvents } = require('./src/handlers/eventHandler');
const { startHealthServer } = require('./src/web');

const token = (process.env.DISCORD_TOKEN || '').trim();
const skipLogin = String(process.env.SKIP_LOGIN || '').toLowerCase() === 'true';

if (!token && !skipLogin) {
  logger.error('DISCORD_TOKEN is missing. Open the .env file and paste your bot token.');
  logger.info('Get it here: https://discord.com/developers/applications -> your app -> Bot -> Reset Token');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // privileged – enable it in the Developer Portal
    GatewayIntentBits.GuildModeration, // ban events + audit log
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // privileged – required for spam/scam scanning
    GatewayIntentBits.GuildWebhooks,
    GatewayIntentBits.GuildInvites,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.GuildMember, Partials.User],
  allowedMentions: { parse: ['users'], repliedUser: false },
});

client.commands = new Collection();
client.aliases = new Collection();
client.cooldowns = new Collection();
client.config = config;
client.store = store;
client.logger = logger;

loadCommands(client);
loadEvents(client);

// start the port immediately so free hosts (Render/Koyeb) see a live service
startHealthServer(client);

process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection:', reason));
process.on('uncaughtException', (err) => logger.error('Uncaught exception:', err));

if (skipLogin) {
  logger.warn('SKIP_LOGIN=true – Discord login skipped (HTTP server only)');
} else {
  client
    .login(token)
    .then(() => logger.info('Gateway connected'))
    .catch((err) => {
      logger.error('Login failed:', err.message);
      if (/invalid token|token/i.test(err.message)) logger.info('Double-check DISCORD_TOKEN in your .env file.');
      if (/disallowed intents/i.test(err.message)) logger.info('Enable "Server Members" and "Message Content" intents in the Developer Portal.');
      process.exit(1);
    });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    logger.info(`Received ${signal}, shutting down…`);
    store.flush();
    client.destroy();
    process.exit(0);
  });
}
