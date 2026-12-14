'use strict';
require('dotenv').config();

const { Client, GatewayIntentBits, Collection } = require('discord.js');
const logger = require('./src/logger');
const { loadCommands } = require('./src/handlers/commandHandler');
const { deploy } = require('./src/deploy');

const token = (process.env.DISCORD_TOKEN || '').trim();
if (!token) {
  logger.error('DISCORD_TOKEN is missing in .env');
  process.exit(1);
}

(async () => {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });
  client.commands = new Collection();
  client.aliases = new Collection();

  loadCommands(client);
  await client.login(token);

  try {
    await deploy(client);
    logger.ready('Slash commands deployed.');
  } catch (err) {
    logger.error('Deploy failed:', err.message);
  } finally {
    client.destroy();
    process.exit(0);
  }
})();
