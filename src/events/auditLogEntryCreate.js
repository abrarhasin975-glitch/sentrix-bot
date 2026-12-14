'use strict';
const store = require('../database');
const antiNuke = require('../security/antiNuke');

module.exports = {
  name: 'auditLogEntryCreate',
  async execute(entry, guild) {
    if (!guild) return;
    const settings = store.get(guild.id);
    if (!settings.guard) return;
    await antiNuke.handleEntry(entry, guild, guild.client);
  },
};
