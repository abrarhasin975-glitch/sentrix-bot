'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { success, error } = require('../../utils/embeds');

module.exports = {
  name: 'clear',
  aliases: ['purge'],
  description: 'Delete the last N messages in this channel (1-100)',
  category: 'moderation',
  adminOnly: true,
  usage: 'clear <1-100>',
  slash: [{ name: 'amount', type: 'integer', description: 'How many messages to delete', required: true, min: 1, max: 100 }],
  async execute(ctx) {
    if (!ctx.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return ctx.reply({ embeds: [error('Missing permission', 'You need the **Manage Messages** permission.')] });
    }

    const amount = Number(ctx.args[0]);
    if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
      return ctx.reply({ embeds: [error('Invalid amount', 'Pick a number between 1 and 100.')] });
    }

    const deleted = await ctx.channel.bulkDelete(amount, true).catch((err) => err);
    if (deleted instanceof Error) {
      return ctx.reply({ embeds: [error('Delete failed', deleted.message.slice(0, 300))] });
    }

    const reply = await ctx.reply({ embeds: [success('Messages deleted', `Removed **${deleted.size}** message(s).`)] });
    if (reply && typeof reply.delete === 'function') {
      setTimeout(() => reply.delete().catch(() => {}), 4000).unref?.();
    }
  },
};
