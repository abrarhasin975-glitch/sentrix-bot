'use strict';
const store = require('../../database');
const { success, error, info } = require('../../utils/embeds');
const { resolveChannel } = require('../../utils/parse');

module.exports = {
  name: 'config',
  aliases: ['setup'],
  description: 'Set the audit log channel and the security alert channel',
  category: 'security',
  adminOnly: true,
  usage: 'config <log|alert|show> [#channel|off]',
  slash: [
    {
      type: 'subcommand',
      name: 'log',
      description: 'Set the detailed audit log channel',
      options: [{ name: 'channel', type: 'channel', description: 'Text channel (omit to disable)', required: false }],
    },
    {
      type: 'subcommand',
      name: 'alert',
      description: 'Set the real-time security alert channel',
      options: [{ name: 'channel', type: 'channel', description: 'Text channel (omit to disable)', required: false }],
    },
    { type: 'subcommand', name: 'show', description: 'Show the current configuration' },
  ],
  async execute(ctx) {
    const key = (ctx.args[0] || 'show').toLowerCase();
    const settings = ctx.settings;

    if (['show', 'status', 'view'].includes(key)) {
      const log = settings.channels.log ? `<#${settings.channels.log}>` : '*not set*';
      const alert = settings.channels.alert ? `<#${settings.channels.alert}>` : '*falls back to the log channel*';
      const wlUsers = settings.whitelist.users.length;
      const wlRoles = settings.whitelist.roles.length;
      return ctx.reply({
        embeds: [
          info('Server configuration', null, [
            { name: 'Prefix', value: `\`${settings.prefix}\``, inline: true },
            { name: 'Audit log', value: log, inline: true },
            { name: 'Security alerts', value: alert, inline: true },
            { name: 'Whitelisted users', value: String(wlUsers), inline: true },
            { name: 'Whitelisted roles', value: String(wlRoles), inline: true },
            { name: 'Master switch', value: settings.guard ? '🟢 on' : '🔴 off', inline: true },
            { name: 'Next step', value: '`security` shows the full module dashboard.', inline: false },
          ]),
        ],
      });
    }

    if (!['log', 'logs', 'alert', 'alerts'].includes(key)) {
      return ctx.reply({ embeds: [error('Unknown option', 'Use `config log #channel`, `config alert #channel` or `config show`.')] });
    }

    const input = ctx.args.slice(1).join(' ').trim();
    const target = input.toLowerCase();

    if (!input || ['off', 'none', 'reset', 'clear'].includes(target)) {
      settings.channels[key.startsWith('log') ? 'log' : 'alert'] = null;
      store.save(ctx.guild.id);
      return ctx.reply({ embeds: [success('Channel cleared', `${key === 'log' || key === 'logs' ? 'Audit log' : 'Security alerts'} disabled.`)] });
    }

    const channel = await resolveChannel(ctx.guild, input);
    if (!channel || !channel.isTextBased()) {
      return ctx.reply({ embeds: [error('Channel not found', 'Mention a text channel, e.g. `config log #mod-logs`.')] });
    }

    const isLog = key.startsWith('log');
    settings.channels[isLog ? 'log' : 'alert'] = channel.id;
    store.save(ctx.guild.id);

    return ctx.reply({
      embeds: [
        success(
          isLog ? 'Audit log set' : 'Security alerts set',
          `${isLog ? 'Detailed audit events' : 'Real-time security alerts'} will be posted in <#${channel.id}>.`
        ),
      ],
    });
  },
};
