'use strict';
const store = require('../../database');
const { success, error } = require('../../utils/embeds');

module.exports = {
  name: 'prefix',
  description: 'Change the command prefix for this server',
  category: 'security',
  adminOnly: true,
  usage: 'prefix <new prefix>',
  slash: [{ name: 'prefix', type: 'string', description: 'New prefix (1-3 characters)', required: true }],
  async execute(ctx) {
    const value = (ctx.args[0] || '').trim();
    if (!value || value.length > 3) {
      return ctx.reply({ embeds: [error('Invalid prefix', 'Choose a prefix between 1 and 3 characters, e.g. `!` or `?`.')] });
    }
    ctx.settings.prefix = value;
    store.save(ctx.guild.id);
    return ctx.reply({ embeds: [success('Prefix updated', `Commands now start with \`${value}\` — try \`${value}security\`.`)] });
  },
};
