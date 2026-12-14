'use strict';
const store = require('../../database');
const { success, warning, info } = require('../../utils/embeds');

module.exports = {
  name: 'guard',
  aliases: ['panic'],
  description: 'Master switch that turns every protection module on or off',
  category: 'security',
  adminOnly: true,
  usage: 'guard <on|off|status>',
  slash: [
    { type: 'subcommand', name: 'on', description: 'Turn every protection module on' },
    { type: 'subcommand', name: 'off', description: 'Turn every protection module off (dangerous)' },
    { type: 'subcommand', name: 'status', description: 'Show the master switch state' },
  ],
  async execute(ctx) {
    const action = (ctx.args[0] || 'status').toLowerCase();

    if (['on', 'enable', 'start'].includes(action)) {
      ctx.settings.guard = true;
      store.save(ctx.guild.id);
      return ctx.reply({ embeds: [success('Guard enabled', 'All protection modules are active again.')] });
    }

    if (['off', 'disable', 'stop'].includes(action)) {
      ctx.settings.guard = false;
      store.save(ctx.guild.id);
      return ctx.reply({
        embeds: [
          warning(
            'Guard disabled',
            '**Every** protection module is now off. The bot will only run commands, it will not punish anyone.\n\nUse `guard on` as soon as possible.'
          ),
        ],
      });
    }

    const s = ctx.settings;
    const modules = ['antiRaid', 'antiNuke', 'antiSpam', 'antiScam', 'automod'];
    const lines = modules.map((key) => `${s[key].enabled ? '🟢' : '🔴'} \`${key}\``).join('\n');

    return ctx.reply({
      embeds: [
        info(
          'Guard status',
          `${s.guard ? '🟢 Master switch is **on**' : '🔴 Master switch is **off** — nothing is protected'}\n\n${lines}`
        ),
      ],
    });
  },
};
