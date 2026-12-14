'use strict';
const store = require('../database');
const { auditLog } = require('../security/alerts');

function snippet(content) {
  if (!content) return '*[content unavailable]*';
  return content.length > 900 ? `${content.slice(0, 900)}…` : content;
}

module.exports = {
  name: 'messageDelete',
  async execute(message) {
    if (!message.guild || !message.author || message.author.bot) return;
    const settings = store.get(message.guild.id);
    if (!settings.guard || !settings.channels.log) return;

    await auditLog(message.guild, {
      title: '🗑️ Message deleted',
      description: `**Author:** ${message.author.tag} (\`${message.author.id}\`)\n**Channel:** <#${message.channelId}>`,
      fields: [{ name: 'Content', value: snippet(message.content) }],
    });
  },
};
