'use strict';
const { PermissionFlagsBits } = require('discord.js');
const { info, error } = require('../../utils/embeds');
const { isLocked } = require('../../security/lockdown');
const antiRaid = require('../../security/antiRaid');

function onoff(value) {
  return value ? '🟢 on' : '🔴 off';
}

module.exports = {
  name: 'security',
  aliases: ['status', 'dashboard'],
  description: 'Full security dashboard: modules, thresholds, permissions and live state',
  category: 'security',
  adminOnly: true,
  usage: 'security',
  slash: [],
  async execute(ctx) {
    const s = ctx.settings;
    const me = ctx.guild.members.me;
    const perms = me ? me.permissions : null;

    if (!s.guard) {
      await ctx.reply({
        embeds: [
          error(
            'Protection is OFF',
            'The master switch is disabled. Nothing will be detected or punished.\n\nRun `guard on` to restore all modules.'
          ),
        ],
      });
      return;
    }

    const raid = antiRaid.status(ctx.guild.id);
    const locked = isLocked(ctx.guild.id);

    const permRow = perms
      ? [
          ['Administrator', PermissionFlagsBits.Administrator],
          ['View Audit Log', PermissionFlagsBits.ViewAuditLog],
          ['Ban Members', PermissionFlagsBits.BanMembers],
          ['Kick Members', PermissionFlagsBits.KickMembers],
          ['Timeout Members', PermissionFlagsBits.ModerateMembers],
          ['Manage Roles', PermissionFlagsBits.ManageRoles],
        ]
          .map(([name, bit]) => `${perms.has(bit) ? '✅' : '❌'} ${name}`)
          .join('\n')
      : '*bot member unavailable*';

    const embed = info('Security dashboard', `Everything below is live for **${ctx.guild.name}**.`, [
      {
        name: '🛡️ Core',
        value: [
          `Master switch: ${onoff(s.guard)}`,
          `Anti-Nuke: ${onoff(s.antiNuke.enabled)} · ${s.antiNuke.threshold} pts / ${s.antiNuke.window}s → \`${s.antiNuke.action}\``,
          `Anti-Raid: ${onoff(s.antiRaid.enabled)} · ${s.antiRaid.joinThreshold} joins / ${s.antiRaid.joinWindow}s → \`${s.antiRaid.action}\``,
        ].join('\n'),
        inline: false,
      },
      {
        name: '🔒 Content',
        value: [
          `Anti-Spam: ${onoff(s.antiSpam.enabled)} · ${s.antiSpam.maxMessages} msg / ${s.antiSpam.window}s → \`${s.antiSpam.action}\``,
          `Anti-Scam: ${onoff(s.antiScam.enabled)} → \`${s.antiScam.action}\``,
          `Automod: ${onoff(s.automod.enabled)} · ${s.automod.words.length} filtered word(s)`,
          `Permission monitor: ${onoff(s.antiNuke.protectPermissions)}`,
        ].join('\n'),
        inline: false,
      },
      {
        name: '📡 Live state',
        value: [
          `Raid mode: ${raid.active ? `🚨 **ACTIVE** (${raid.secondsLeft}s left)` : 'inactive'}`,
          `Lockdown: ${locked ? '🔒 **ACTIVE**' : 'open'}`,
          `Alert channel: ${s.channels.alert ? `<#${s.channels.alert}>` : s.channels.log ? `<#${s.channels.log}> (log)` : '❌ not set'}`,
          `Audit log: ${s.channels.log ? `<#${s.channels.log}>` : '❌ not set'}`,
          `Whitelist: ${s.whitelist.users.length} user(s), ${s.whitelist.roles.length} role(s)`,
        ].join('\n'),
        inline: false,
      },
      { name: '🤖 My permissions', value: permRow, inline: true },
      {
        name: 'Next steps',
        value: s.channels.log
          ? '`antinuke status` · `antiraid status` · `whitelist list`'
          : '**Set a log channel first:** `config log #mod-logs`',
        inline: true,
      },
    ]);

    await ctx.reply({ embeds: [embed] });
  },
};
