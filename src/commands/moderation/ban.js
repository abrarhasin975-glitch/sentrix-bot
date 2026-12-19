'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { resolveMember } = require('../../utils/parse');
const { success, error, nameOf } = require('../../utils/embeds');

module.exports = {
  name: 'ban',
  description: 'Ban a member from the server',
  category: 'moderation',
  adminOnly: true,
  usage: 'ban <user> [reason]',
  slash: [
    { name: 'user', type: 'user', description: 'Member to ban', required: true },
    { name: 'reason', type: 'string', description: 'Reason for the ban', required: false },
  ],
  async execute(ctx) {
    if (!ctx.member.permissions.has(PermissionFlagsBits.BanMembers)) {
      return ctx.reply({ embeds: [error('Missing permission', 'You need the **Ban Members** permission.')] });
    }

    const target = await resolveMember(ctx.guild, ctx.args[0]);
    if (!target) {
      // allow banning users who already left, as long as we got a raw ID
      const rawId = String(ctx.args[0] || '').replace(/[<@!>]/g, '');
      if (/^\d{15,25}$/.test(rawId)) {
        const user = await ctx.client.users.fetch(rawId).catch(() => null);
        if (!user) return ctx.reply({ embeds: [error('User not found', 'That ID does not belong to any Discord user.')] });
        const reason = ctx.args.slice(1).join(' ').trim() || 'No reason provided';
        const banned = await ctx.guild.bans.create(user.id, { reason: `${ctx.author.tag}: ${reason}` }).catch((e) => e);
        if (banned instanceof Error) return ctx.reply({ embeds: [error('Ban failed', banned.message.slice(0, 300))] });
        return ctx.reply({
          embeds: [
            success('User banned', `**${nameOf(user)}** was banned from the server.`, [
              { name: '👤 User', value: `**${nameOf(user)}**`, inline: true },
              { name: '🛡️ Moderator', value: `**${nameOf(ctx.author)}**`, inline: true },
              { name: '📄 Reason', value: reason.slice(0, 900), inline: false },
            ]),
          ],
        });
      }
      return ctx.reply({ embeds: [error('User not found', 'Mention a member or paste their user ID.')] });
    }
    if (target.id === ctx.author.id) return ctx.reply({ embeds: [error('Not possible', 'You cannot ban yourself.')] });
    if (target.id === ctx.client.user.id) return ctx.reply({ embeds: [error('Not possible', 'I will not ban myself.')] });
    if (target.id === ctx.guild.ownerId) return ctx.reply({ embeds: [error('Not possible', 'The server owner cannot be banned.')] });

    const me = ctx.guild.members.me;
    if (me && target.roles.highest.position >= me.roles.highest.position) {
      return ctx.reply({ embeds: [error('Role too high', `**${nameOf(target)}** has a role above mine. Move my role higher.`)] });
    }

    const reason = ctx.args.slice(1).join(' ').trim() || 'No reason provided';
    await ctx.guild.members.ban(target.id, { reason: `${ctx.author.tag} (${ctx.author.id}): ${reason}` });

    return ctx.reply({
      embeds: [
        success('Member banned', `**${nameOf(target)}** was banned from the server.`, [
          { name: '👤 User', value: `**${nameOf(target)}**`, inline: true },
          { name: '🛡️ Moderator', value: `**${nameOf(ctx.member || ctx.author)}**`, inline: true },
          { name: '📄 Reason', value: reason.slice(0, 900), inline: false },
        ]),
      ],
    });
  },
};
