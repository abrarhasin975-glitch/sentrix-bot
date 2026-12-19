'use strict';
const store = require('../../database');
const { success, error, warning, build, moduleColor } = require('../../utils/embeds');

const kebab = (key) => String(key).replace(/([A-Z])/g, '-$1').toLowerCase();
const norm = (value) => String(value).toLowerCase().replace(/[-_\s]/g, '');

function optionType(field) {
  if (field.type === 'integer') return 'integer';
  if (field.type === 'boolean') return 'boolean';
  return 'string';
}

/**
 * Builds a standard `on / off / status / <setting>` command for one module.
 * Slash version exposes every setting as its own subcommand, so the user only
 * ever has to pick from Discord's popup – no typing required.
 */
function createModuleCommand({ name, module: moduleKey, description, aliases = [], fields = [], intro, extraSubcommands = [] }) {
  const usageLines = [
    `\`${name} on\` / \`${name} off\``,
    `\`${name} status\``,
    ...fields.map((field) => `\`${name} ${field.key} <value>\` — ${field.label}`),
  ];

  const slash = [
    { type: 'subcommand', name: 'on', description: `Turn ${name} protection on` },
    { type: 'subcommand', name: 'off', description: `Turn ${name} protection off` },
    { type: 'subcommand', name: 'status', description: 'Show the current settings' },
    ...fields.map((field) => ({
      type: 'subcommand',
      name: kebab(field.key),
      description: `${field.label}${field.type === 'choice' ? ` (${field.choices.join(' / ')})` : ''}`,
      options: [
        {
          name: 'value',
          type: optionType(field),
          description: field.label,
          required: true,
          choices: field.type === 'choice' ? field.choices : undefined,
          min: field.min,
          max: field.max,
        },
      ],
    })),
    ...extraSubcommands,
  ];

  function statusEmbed(settings) {
    const mod = settings[moduleKey];
    const out = fields.map((field) => {
      const value = mod[field.key];
      let display;
      if (typeof value === 'boolean') display = value ? '✅ on' : '❌ off';
      else display = `\`${value}\``;
      return { name: field.label, value: display, inline: true };
    });

    return build(
      moduleColor(moduleKey),
      `⚙️ ${name} · settings`,
      `${mod.enabled ? '🟢 Module is **enabled**' : '🔴 Module is **disabled**'}${intro ? `\n${intro}` : ''}`,
      out
    );
  }

  return {
    name,
    aliases,
    description,
    category: 'security',
    adminOnly: true,
    usage: usageLines.join('\n'),
    slash,
    fields,
    statusEmbed,
    async execute(ctx) {
      const settings = ctx.settings;
      const mod = settings[moduleKey];
      const [rawAction, ...rest] = ctx.args;
      const value = rest.join(' ').trim();
      const action = (rawAction || 'status').toLowerCase();

      if (['on', 'enable', 'true'].includes(action)) {
        mod.enabled = true;
        store.save(ctx.guild.id);
        return ctx.reply({ embeds: [success(`${name} enabled`, `The **${name}** module is now protecting this server.`)] });
      }

      if (['off', 'disable', 'false'].includes(action)) {
        mod.enabled = false;
        store.save(ctx.guild.id);
        return ctx.reply({
          embeds: [warning(`${name} disabled`, `The **${name}** module will no longer act. Re-enable it with \`/${name} on\``)],
        });
      }

      if (['status', 'show', 'info'].includes(action)) {
        return ctx.reply({ embeds: [statusEmbed(settings)] });
      }

      const field = fields.find(
        (f) => norm(f.key) === norm(action) || (f.aliases || []).some((alias) => norm(alias) === norm(action))
      );

      if (!field) {
        return ctx.reply({ embeds: [error('Unknown option', `Valid options:\n${usageLines.join('\n')}`)] });
      }

      if (!value) {
        return ctx.reply({ embeds: [error('Value required', `Usage: \`/${name} ${kebab(field.key)} value:<${optionType(field)}>\``)] });
      }

      let parsed;
      if (field.type === 'boolean') {
        const lower = value.toLowerCase();
        if (['on', 'true', 'yes', '1', 'enable'].includes(lower)) parsed = true;
        else if (['off', 'false', 'no', '0', 'disable'].includes(lower)) parsed = false;
        else return ctx.reply({ embeds: [error('Invalid value', 'Use `on` or `off`.')] });
      } else if (field.type === 'integer') {
        const num = Number(value.replace(/[^\d-]/g, ''));
        if (!Number.isFinite(num)) return ctx.reply({ embeds: [error('Invalid value', 'That is not a number.')] });
        if (field.min !== undefined && num < field.min) {
          return ctx.reply({ embeds: [error('Too low', `Minimum is \`${field.min}\`.`)] });
        }
        if (field.max !== undefined && num > field.max) {
          return ctx.reply({ embeds: [error('Too high', `Maximum is \`${field.max}\`.`)] });
        }
        parsed = num;
      } else if (field.type === 'choice') {
        const match = field.choices.find((choice) => choice.toLowerCase() === value.toLowerCase());
        if (!match) {
          return ctx.reply({
            embeds: [error('Invalid value', `Choose one of: ${field.choices.map((c) => `\`${c}\``).join(', ')}`)],
          });
        }
        parsed = match;
      } else {
        parsed = value;
      }

      mod[field.key] = parsed;
      store.save(ctx.guild.id);

      return ctx.reply({
        embeds: [
          success(
            'Setting updated',
            `**${field.label}** is now \`${parsed}\`.\n\nUse \`/${name} status\` to review everything.`
          ),
        ],
      });
    },
  };
}

module.exports = { createModuleCommand, kebab, norm };
