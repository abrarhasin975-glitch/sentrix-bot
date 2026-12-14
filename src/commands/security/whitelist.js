'use strict';
const store = require('../../database');
const { success, error, info } = require('../../utils/embeds');
const { resolveMember, resolveRole } = require('../../utils/parse');

module.exports = {
  name: 'whitelist',
  aliases: ['wl', 'trust'],
  description: 'Trust users or roles so the protection modules never punish them',
  category: 'security',
  adminOnly: true,
  usage: 'whitelist <add|remove|list> [@user|@role|ID]',
  slash: [
    {
      type: 'subcommand',
      name: 'add',
      description: 'Trust a user or role (never auto-punished)',
      options: [
        { name: 'user', type: 'user', description: 'User to trust', required: false },
        { name: 'role', type: 'role', description: 'Role to trust', required: false },
      ],
    },
    {
      type: 'subcommand',
      name: 'remove',
      description: 'Remove a user or role from the whitelist',
      options: [
        { name: 'user', type: 'user', description: 'User to remove', required: false },
        { name: 'role', type: 'role', description: 'Role to remove', required: false },
      ],
    },
    { type: 'subcommand', name: 'list', description: 'Show every trusted user and role' },
  ],
  async execute(ctx) {
    const [rawAction, ...rest] = ctx.args;
    const action = (rawAction || 'list').toLowerCase();
    const whitelist = ctx.settings.whitelist;

    if (['list', 'show', 'view'].includes(action)) {
      const users = whitelist.users.length ? whitelist.users.map((id) => `<@${id}>`).join(', ') : '*none*';
      const roles = whitelist.roles.length ? whitelist.roles.map((id) => `<@&${id}>`).join(', ') : '*none*';
      return ctx.reply({
        embeds: [
          info(
            'Whitelist',
            [
              `**Trusted users (${whitelist.users.length})**\n${users}`,
              '',
              `**Trusted roles (${whitelist.roles.length})**\n${roles}`,
              '',
              '> Whitelisted members are never auto-punished.\n> The server owner and the bot developer are always exempt.',
            ].join('\n')
          ),
        ],
      });
    }

    if (!['add', 'remove', 'delete', 'del'].includes(action)) {
      return ctx.reply({ embeds: [error('Unknown option', 'Use `whitelist add|remove|list [user|role]`')] });
    }

    const input = rest.join(' ').trim();
    if (!input) {
      return ctx.reply({ embeds: [error('Target required', `Usage: \`whitelist ${action} @user\` or \`whitelist ${action} @role\``)] });
    }

    let role = null;
    let member = null;

    if (input.startsWith('<@&')) role = await resolveRole(ctx.guild, input);
    if (!role) {
      member = await resolveMember(ctx.guild, input);
      if (!member) role = await resolveRole(ctx.guild, input);
    }

    if (!member && !role) {
      return ctx.reply({ embeds: [error('Not found', 'No member or role matched that input. Try mentioning them or pasting their ID.')] });
    }
    if (role && role.id === ctx.guild.id) {
      return ctx.reply({ embeds: [error('Not allowed', '`@everyone` cannot be whitelisted.')] });
    }

    const id = member ? member.id : role.id;
    const list = member ? whitelist.users : whitelist.roles;
    const label = member ? `<@${id}>` : `<@&${id}>`;

    if (action === 'add') {
      if (list.includes(id)) return ctx.reply({ embeds: [info('Already trusted', `${label} is already whitelisted.`)] });
      list.push(id);
      store.save(ctx.guild.id);
      return ctx.reply({ embeds: [success('Whitelisted', `${label} will never be auto-punished by the protection modules.`)] });
    }

    const index = list.indexOf(id);
    if (index === -1) return ctx.reply({ embeds: [info('Not whitelisted', `${label} was not on the whitelist.`)] });
    list.splice(index, 1);
    store.save(ctx.guild.id);
    return ctx.reply({ embeds: [success('Removed', `${label} is no longer whitelisted.`)] });
  },
};
