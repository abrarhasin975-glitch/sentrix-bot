'use strict';
const { EmbedBuilder } = require('discord.js');
const config = require('../../../config/default');
const { isStaff } = require('../../utils/permissions');

const CATEGORY_META = {
  security: { label: '🛡️ Security', order: 1 },
  moderation: { label: '🔨 Moderation', order: 2 },
  general: { label: '⚙️ General', order: 3 },
};

module.exports = {
  name: 'help',
  aliases: ['h', 'commands'],
  description: 'Show every command with a short explanation',
  category: 'general',
  usage: 'help',
  slash: [],
  async execute(ctx) {
    const prefix = ctx.settings.prefix || ctx.client.config.prefix;
    const groups = new Map();

    for (const command of ctx.client.commands.values()) {
      if (command.adminOnly && !isStaff(ctx.member)) continue;
      if (!groups.has(command.category)) groups.set(command.category, []);
      groups.get(command.category).push(command);
    }

    const embed = new EmbedBuilder()
      .setColor(config.colors.brand)
      .setTitle('🛡️ SENTRIX · Command list')
      .setDescription(
        [
          '**Just type `/` in the chat box** — Discord shows every command, no prefix needed.',
          'When you pick one, Discord also shows its options and settings as buttons.',
          '',
          '> Prefer typing? `' + prefix + 'help` and `@SENTRIX help` work too.',
        ].join('\n')
      )
      .setTimestamp();

    embed.addFields({
      name: '🚀 Start here',
      value: [
        '`/security` — protection dashboard (modules, thresholds, permissions)',
        '`/config log` — set the audit-log channel',
        '`/config alert` — set the security-alert channel',
        '`/whitelist add` — trust your staff so they are never auto-punished',
        '`/antinuke` · `/antiraid` · `/antispam` · `/antiscam` · `/automod` — tuning',
        '`/lockdown` — freeze the server instantly · `/guard` — master kill switch',
      ].join('\n'),
    });

    const sorted = [...groups.entries()].sort(
      (a, b) => (CATEGORY_META[a[0]]?.order || 99) - (CATEGORY_META[b[0]]?.order || 99)
    );

    for (const [category, commands] of sorted) {
      const list = commands
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((cmd) => `\`/${cmd.name}\` — ${cmd.description}`)
        .join('\n');

      embed.addFields({
        name: CATEGORY_META[category]?.label || category,
        value: list.slice(0, 1024),
      });
    }

    embed.setFooter({ text: 'Security commands need the Manage Server permission.' });

    await ctx.reply({ embeds: [embed] });
  },
};
