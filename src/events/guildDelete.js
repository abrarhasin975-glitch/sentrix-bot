'use strict';
const logger = require('../logger');

module.exports = {
  name: 'guildDelete',
  async execute(guild) {
    logger.info(`Removed from server: ${guild.name} (${guild.id})`);
  },
};
