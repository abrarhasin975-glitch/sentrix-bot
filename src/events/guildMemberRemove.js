'use strict';
const store = require('../database');
const { auditLog } = require('../security/alerts');
const { formatDuration } = require('../utils/time');
const { nameOf } = require('../utils/embeds');

module.exports = {
  name: 'guildMemberRemove',
  async execute(member) {
    const guild = member.guild;
    if (!guild) return;
    const settings = store.get(guild.id);
    if (!settings.guard || !settings.channels.log) return;

    const joined = member.joinedTimestamp;
    const stayed = joined ? formatDuration(Date.now() - joined) : 'unknown';

    await auditLog(guild, {
      title: '📤 Member left',
      color: 0xf59e0b,
      thumbnail: member.user?.displayAvatarURL?.({ size: 64, extension: 'png' }),
      description: `**${nameOf(member)}** left the server.`,
      fields: [
        { name: '⏳ Stayed for', value: `**${stayed}**`, inline: true },
        { name: '👥 Members now', value: `**${guild.memberCount}**`, inline: true },
      ],
    });
  },
};
