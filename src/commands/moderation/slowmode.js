'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { resolveChannel } = require('../../utils/parse');
const { success, error } = require('../../utils/embeds');

module.exports = {
  name: 'slowmode',
  description: 'Set the slowmode of a channel (0-21600 seconds)',
  category: 'moderation',
  adminOnly: true,
  usage: 'slowmode <seconds|off> [#channel]',
  slash: [
    { name: 'seconds', type: 'integer', description: '0-21600, use 0 for off', required: true, min: 0, max: 21600 },
    { name: 'channel', type: 'channel', description: 'Channel (defaults to the current one)', required: false },
  ],
  async execute(ctx) {
    if (!ctx.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return ctx.reply({ embeds: [error('Missing permission', 'You need the **Manage Channels** permission.')] });
    }

    const raw = (ctx.args[0] || '').toLowerCase();
    const seconds = ['off', '0', 'none'].includes(raw) ? 0 : Number(raw);
    if (!Number.isInteger(seconds) || seconds < 0 || seconds > 21600) {
      return ctx.reply({ embeds: [error('Invalid value', 'Use a number of seconds between 0 and 21600, or `off`.')] });
    }

    const channel = (ctx.args[1] && (await resolveChannel(ctx.guild, ctx.args[1]))) || ctx.channel;
    if (!channel || !channel.isTextBased()) {
      return ctx.reply({ embeds: [error('Invalid channel', 'Mention a text channel.')] });
    }

    await channel.setRateLimitPerUser(seconds, `Slowmode by ${ctx.author.tag}`);

    return ctx.reply({
      embeds: [
        success(
          'Slowmode updated',
          seconds ? `<#${channel.id}> now has a **${seconds}s** slowmode.` : `Slowmode removed from <#${channel.id}>.`
        ),
      ],
    });
  },
};
