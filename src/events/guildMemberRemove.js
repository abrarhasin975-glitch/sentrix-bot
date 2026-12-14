'use strict';
const store = require('../database');
const { auditLog } = require('../security/alerts');
const { formatDuration } = require('../utils/time');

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
      description: `**${member.user.tag}** (\`${member.id}\`)`,
      fields: [
        { name: 'Stayed for', value: stayed, inline: true },
        { name: 'Members', value: String(guild.memberCount), inline: true },
      ],
    });
  },
};
