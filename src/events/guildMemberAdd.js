'use strict';
const antiRaid = require('../security/antiRaid');
const logger = require('../logger');

module.exports = {
  name: 'guildMemberAdd',
  async execute(member) {
    try {
      await antiRaid.onJoin(member);
    } catch (err) {
      logger.error(`Anti-Raid join handler failed in ${member.guild?.name}:`, err);
    }
  },
};
