'use strict';
const { lockdown, unlock, isLocked } = require('../../security/lockdown');
const { success, warning, info } = require('../../utils/embeds');

module.exports = {
  name: 'lockdown',
  aliases: ['freeze'],
  description: 'Freeze every text channel instantly, or lift the lockdown',
  category: 'security',
  adminOnly: true,
  usage: 'lockdown <on|off|status>',
  slash: [
    { type: 'subcommand', name: 'on', description: 'Freeze every text channel' },
    { type: 'subcommand', name: 'off', description: 'Lift the lockdown and restore permissions' },
    { type: 'subcommand', name: 'status', description: 'Show the lockdown state' },
  ],
  async execute(ctx) {
    const raw = (ctx.args[0] || '').toLowerCase();
    const locked = isLocked(ctx.guild.id);
    const action = raw || (locked ? 'status' : 'on');

    if (action === 'status') {
      return ctx.reply({
        embeds: [
          locked
            ? warning('Lockdown is active', '`@everyone` cannot send messages. Use `lockdown off` to restore permissions.')
            : info('Server is open', 'No lockdown snapshot stored. Use `lockdown on` to freeze the server.'),
        ],
      });
    }

    if (['on', 'start', 'enable'].includes(action)) {
      const result = await lockdown(ctx.guild, `Manual lockdown by ${ctx.author.tag}`);
      if (result.already) return ctx.reply({ embeds: [warning('Already locked down', 'A lockdown snapshot already exists. Use `lockdown off` first.')] });
      return ctx.reply({
        embeds: [success('Lockdown activated', `Froze **${result.channels}** text channel(s). Run \`lockdown off\` when the threat is over.`)],
      });
    }

    if (['off', 'stop', 'disable', 'lift'].includes(action)) {
      const result = await unlock(ctx.guild, `Lockdown lifted by ${ctx.author.tag}`);
      if (!result.wasLocked) return ctx.reply({ embeds: [info('Nothing to unlock', 'This server was not locked down.')] });
      return ctx.reply({ embeds: [success('Lockdown lifted', `Restored permissions on **${result.channels}** channel(s).`)] });
    }

    return ctx.reply({ embeds: [info('Usage', '`lockdown on` · `lockdown off` · `lockdown status`')] });
  },
};
