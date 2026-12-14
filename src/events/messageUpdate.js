'use strict';
const store = require('../database');
const { auditLog } = require('../security/alerts');

module.exports = {
  name: 'messageUpdate',
  async execute(oldMessage, newMessage) {
    if (!newMessage.guild || !newMessage.author || newMessage.author.bot) return;
    if (oldMessage.content === newMessage.content) return;

    const settings = store.get(newMessage.guild.id);
    if (!settings.guard || !settings.channels.log) return;

    await auditLog(newMessage.guild, {
      title: '✏️ Message edited',
      description: `**Author:** ${newMessage.author.tag} (\`${newMessage.author.id}\`)\n**Channel:** <#${newMessage.channelId}>\n[Jump to message](${newMessage.url})`,
      fields: [
        { name: 'Before', value: (oldMessage.content || '*[unknown]*').slice(0, 900) },
        { name: 'After', value: (newMessage.content || '*[unknown]*').slice(0, 900) },
      ],
    });
  },
};
