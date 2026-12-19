'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { resolveMember, parseDurationLoose } = require('../../utils/parse');
const { success, error, nameOf } = require('../../utils/embeds');
const { formatDuration } = require('../../utils/time');

const MAX_MS = 28 * 24 * 60 * 60 * 1000;

module.exports = {
  name: 'timeout',
  aliases: ['mute'],
  description: 'Time out a member (max 28 days)',
  category: 'moderation',
  adminOnly: true,
  usage: 'timeout <user> <duration> [reason]  —  e.g. timeout @user 10m spam',
  slash: [
    { name: 'user', type: 'user', description: 'Member to time out', required: true },
    { name: 'duration', type: 'string', description: '10m, 2h, 7d (max 28d)', required: true },
    { name: 'reason', type: 'string', description: 'Reason', required: false },
  ],
  async execute(ctx) {
    if (!ctx.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return ctx.reply({ embeds: [error('Missing permission', 'You need the **Timeout Members** permission.')] });
    }

    const target = await resolveMember(ctx.guild, ctx.args[0]);
    if (!target) return ctx.reply({ embeds: [error('User not found', 'Mention a member or paste their user ID.')] });

    const ms = parseDurationLoose(ctx.args[1]);
    if (!ms || ms < 1000) {
      return ctx.reply({ embeds: [error('Invalid duration', 'Use `30s`, `10m`, `2h` or `7d` (max 28 days).')] });
    }
    if (ms > MAX_MS) return ctx.reply({ embeds: [error('Too long', 'Discord allows a maximum of 28 days.')] });

    if (target.id === ctx.author.id) return ctx.reply({ embeds: [error('Not possible', 'You cannot time yourself out.')] });
    if (target.id === ctx.guild.ownerId) return ctx.reply({ embeds: [error('Not possible', 'The server owner cannot be timed out.')] });

    const me = ctx.guild.members.me;
    if (me && target.roles.highest.position >= me.roles.highest.position) {
      return ctx.reply({ embeds: [error('Role too high', `**${nameOf(target)}** has a role above mine.`)] });
    }

    const reason = ctx.args.slice(2).join(' ').trim() || 'No reason provided';
    await target.timeout(ms, `${ctx.author.tag} (${ctx.author.id}): ${reason}`);

    return ctx.reply({
      embeds: [
        success(
          'Member timed out',
          `**${nameOf(target)}** is muted for **${formatDuration(ms)}**.`,
          [
            { name: '👤 User', value: `**${nameOf(target)}**`, inline: true },
            { name: '⏳ Duration', value: `**${formatDuration(ms)}**`, inline: true },
            { name: '🛡️ Moderator', value: `**${nameOf(ctx.member || ctx.author)}**`, inline: true },
            { name: '📄 Reason', value: reason.slice(0, 900), inline: false },
          ]
        ),
      ],
    });
  },
};
