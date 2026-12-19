'use strict';
const store = require('../database');
const { auditLog } = require('../security/alerts');
const { nameOf } = require('../utils/embeds');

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
      color: 0xed4245,
      thumbnail: message.author.displayAvatarURL?.({ size: 64, extension: 'png' }),
      description: `A message from **${nameOf(message.member || message.author)}** was deleted in <#${message.channelId}>.`,
      fields: [{ name: '💬 Content', value: snippet(message.content) }],
    });
  },
};
