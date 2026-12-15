'use strict';
const store = require('../database');
const antiNuke = require('../security/antiNuke');

module.exports = {
  // discord.js v14 emits `guildAuditLogEntryCreate`; v15 renamed it to
  // `auditLogEntryCreate`. Registering both means the guard works on either
  // version – before this the event never fired and no protection ran.
  name: 'guildAuditLogEntryCreate',
  also: ['auditLogEntryCreate'],
  async execute(entry, guild) {
    if (!guild) return;
    const settings = store.get(guild.id);
    if (!settings.guard) return;
    await antiNuke.handleEntry(entry, guild, guild.client);
  },
};
