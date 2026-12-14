'use strict';
const { ActivityType } = require('discord.js');
const logger = require('../logger');
const { deploy } = require('../deploy');

let started = false;

async function run(client) {
  if (started) return;
  started = true;

  logger.ready(
    `Logged in as ${client.user.tag} | ${client.guilds.cache.size} server(s) | ${client.guilds.cache.reduce(
      (total, guild) => total + guild.memberCount,
      0
    )} members`
  );

  client.user.setPresence({
    status: 'online',
    activities: [{ name: '/help | guarding your server', type: ActivityType.Watching }],
  });

  if (String(process.env.AUTO_DEPLOY || 'true').toLowerCase() !== 'false') {
    try {
      await deploy(client);
    } catch (err) {
      logger.warn(`Slash command registration failed: ${err.message}`);
    }
  }

  logger.info(
    `Invite: https://discord.com/api/oauth2/authorize?client_id=${client.user.id}&permissions=8&scope=bot%20applications.commands`
  );
}

module.exports = {
  name: 'clientReady',
  // v14 still emits the old `ready` name, v15 only emits `clientReady`
  also: ['ready'],
  once: true,
  execute: run,
};
