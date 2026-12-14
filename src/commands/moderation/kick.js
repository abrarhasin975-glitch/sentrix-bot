'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { resolveMember } = require('../../utils/parse');
const { success, error } = require('../../utils/embeds');

module.exports = {
  name: 'kick',
  description: 'Kick a member from the server',
  category: 'moderation',
  adminOnly: true,
  usage: 'kick <user> [reason]',
  slash: [
    { name: 'user', type: 'user', description: 'Member to kick', required: true },
    { name: 'reason', type: 'string', description: 'Reason for the kick', required: false },
  ],
  async execute(ctx) {
    if (!ctx.member.permissions.has(PermissionFlagsBits.KickMembers)) {
      return ctx.reply({ embeds: [error('Missing permission', 'You need the **Kick Members** permission.')] });
    }

    const target = await resolveMember(ctx.guild, ctx.args[0]);
    if (!target) return ctx.reply({ embeds: [error('User not found', 'Mention a member or paste their user ID.')] });
    if (target.id === ctx.author.id) return ctx.reply({ embeds: [error('Not possible', 'You cannot kick yourself.')] });
    if (target.id === ctx.client.user.id) return ctx.reply({ embeds: [error('Not possible', 'I will not kick myself.')] });
    if (target.id === ctx.guild.ownerId) return ctx.reply({ embeds: [error('Not possible', 'The server owner cannot be kicked.')] });

    const me = ctx.guild.members.me;
    if (me && target.roles.highest.position >= me.roles.highest.position) {
      return ctx.reply({ embeds: [error('Role too high', `${target.user.tag} has a role above mine. Move my role higher.`)] });
    }

    const reason = ctx.args.slice(1).join(' ').trim() || 'No reason provided';
    await target.kick(`${ctx.author.tag} (${ctx.author.id}): ${reason}`);

    return ctx.reply({
      embeds: [success('Member kicked', `**${target.user.tag}** (\`${target.id}\`) was kicked.\n**Reason:** ${reason}`)],
    });
  },
};
