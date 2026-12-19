'use strict';
const store = require('../../database');
const { success, error, info, nameOf } = require('../../utils/embeds');
const { resolveMember, resolveRole } = require('../../utils/parse');

module.exports = {
  name: 'whitelist',
  aliases: ['wl', 'trust'],
  description: 'Trust users or roles – they can do anything and are never auto-punished',
  category: 'security',
  adminOnly: true,
  usage: 'whitelist <add|remove|list> [@user|@role|ID ...]',
  slash: [
    {
      type: 'subcommand',
      name: 'add',
      description: 'Trust a user or role (full immunity + may change roles)',
      options: [
        { name: 'user', type: 'user', description: 'User to trust', required: false },
        { name: 'role', type: 'role', description: 'Role to trust', required: false },
        { name: 'ids', type: 'string', description: 'More user IDs, separated by commas', required: false },
      ],
    },
    {
      type: 'subcommand',
      name: 'remove',
      description: 'Remove a user or role from the whitelist',
      options: [
        { name: 'user', type: 'user', description: 'User to remove', required: false },
        { name: 'role', type: 'role', description: 'Role to remove', required: false },
        { name: 'ids', type: 'string', description: 'More user IDs, separated by commas', required: false },
      ],
    },
    { type: 'subcommand', name: 'list', description: 'Show every trusted user and role' },
  ],
  async execute(ctx) {
    const [rawAction, ...rest] = ctx.args;
    const action = (rawAction || 'list').toLowerCase();
    const whitelist = ctx.settings.whitelist;

    if (['list', 'show', 'view'].includes(action)) {
      const users = whitelist.users.length
        ? (
            await Promise.all(
              whitelist.users.map(async (id) => {
                const member = ctx.guild.members.cache.get(id);
                let user = member?.user || ctx.client.users.cache.get(id);
                if (!user) user = await ctx.client.users.fetch(id).catch(() => null);
                if (!user) return '👤 *unknown user*';
                const name = nameOf(member || user);
                const tags = `${user.bot ? ' 🤖' : ''}${member ? '' : ' · *not in server*'}`;
                return `👤 **${name}**${tags}`;
              })
            )
          ).join('\n')
        : '*none*';
      const roles = whitelist.roles.length
        ? whitelist.roles
            .map((id) => {
              const role = ctx.guild.roles.cache.get(id);
              return role ? `🎭 **@${role.name}**` : '🎭 *deleted role*';
            })
            .join('\n')
        : '*none*';

      return ctx.reply({
        embeds: [
          info(
            `Whitelist · ${ctx.guild.name}`,
            [
              `**👤 Trusted users (${whitelist.users.length})**\n${users}`,
              '',
              `**🎭 Trusted roles (${whitelist.roles.length})**\n${roles}`,
              '',
              '> ✅ Trusted members can do **anything** — create, edit, move or delete roles, delete channels — and are never auto-punished.',
              '> ⛔ Anybody else who creates or changes a role is **kicked immediately**.',
              '> 👑 The server owner and the bot developer are always exempt.',
            ].join('\n'),
            [
              { name: '➕ Add', value: '`/whitelist add` — pick a user or role', inline: true },
              { name: '➖ Remove', value: '`/whitelist remove` — pick a user or role', inline: true },
            ]
          ),
        ],
      });
    }

    if (!['add', 'remove', 'delete', 'del'].includes(action)) {
      return ctx.reply({ embeds: [error('Unknown option', 'Use `/whitelist add`, `/whitelist remove` or `/whitelist list`.')] });
    }

    const tokens = rest
      .join(' ')
      .split(/[\s,]+/)
      .map((token) => token.trim())
      .filter(Boolean);

    if (!tokens.length) {
      return ctx.reply({
        embeds: [
          error(
            'Target required',
            `Use \`/whitelist ${action}\` and pick a user or role, or mention them in chat.\nYou can also paste several user IDs at once.`
          ),
        ],
      });
    }

    const added = [];
    const skipped = [];

    for (const token of tokens) {
      let role = null;
      let member = null;

      if (token.startsWith('<@&')) role = await resolveRole(ctx.guild, token);
      if (!role) {
        member = await resolveMember(ctx.guild, token);
        if (!member) role = await resolveRole(ctx.guild, token);
      }

      if (!member && !role) {
        skipped.push('❓ Unknown user or role — not found');
        continue;
      }
      if (role && role.id === ctx.guild.id) {
        skipped.push('⛔ `@everyone` — not allowed');
        continue;
      }

      const id = member ? member.id : role.id;
      const list = member ? whitelist.users : whitelist.roles;
      const label = member ? `👤 **${nameOf(member)}**` : `🎭 **@${role.name}**`;

      if (action === 'add') {
        if (list.includes(id)) {
          skipped.push(`${label} — already trusted`);
          continue;
        }
        list.push(id);
        added.push(label);
      } else {
        const index = list.indexOf(id);
        if (index === -1) {
          skipped.push(`${label} — not on the whitelist`);
          continue;
        }
        list.splice(index, 1);
        added.push(label);
      }
    }

    if (!added.length) {
      return ctx.reply({ embeds: [info('Nothing changed', skipped.join('\n') || 'No valid target found.')] });
    }

    store.save(ctx.guild.id);

    const isAdd = action === 'add';
    const fields = [];
    if (skipped.length) fields.push({ name: '⏭️ Skipped', value: skipped.join('\n').slice(0, 1000), inline: false });
    if (isAdd) {
      fields.push({
        name: '🛡️ What changed',
        value: '> They can now do anything in this server.\n> Anybody else who touches a role gets **kicked**.',
        inline: false,
      });
    }

    return ctx.reply({
      embeds: [
        success(
          isAdd ? `Whitelisted · ${added.length}` : `Removed · ${added.length}`,
          added.join('\n').slice(0, 1000),
          fields
        ),
      ],
    });
  },
};
