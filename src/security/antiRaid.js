'use strict';
const store = require('../database');
const logger = require('../logger');
const { punish } = require('./actions');
const { securityAlert, auditLog } = require('./alerts');
const { lockdown } = require('./lockdown');
const { ageInDays, formatDuration } = require('../utils/time');
const { nameOf } = require('../utils/embeds');

/** guildId -> timestamps of recent joins */
const joins = new Map();
/** guildId -> timestamp when raid mode expires */
const raidUntil = new Map();

function isRaidActive(guildId) {
  const until = raidUntil.get(guildId);
  if (!until) return false;
  if (Date.now() > until) {
    raidUntil.delete(guildId);
    return false;
  }
  return true;
}

function raidSecondsLeft(guildId) {
  const until = raidUntil.get(guildId);
  return until ? Math.max(0, Math.ceil((until - Date.now()) / 1000)) : 0;
}

async function onJoin(member) {
  const guild = member.guild;
  const settings = store.get(guild.id);
  if (!settings.guard) return;

  const cfg = settings.antiRaid;
  const accountAge = ageInDays(member.user.createdTimestamp);

  if (cfg.alertOnJoin && settings.channels.log) {
    await auditLog(guild, {
      title: '📥 Member joined',
      color: 0x57f287,
      thumbnail: member.user?.displayAvatarURL?.({ size: 64, extension: 'png' }),
      description: `**${nameOf(member)}** joined the server.`,
      fields: [
        { name: '📅 Account created', value: `${accountAge.toFixed(1)} days ago`, inline: true },
        { name: '👥 Members', value: String(guild.memberCount), inline: true },
      ],
    });
  }

  if (!cfg.enabled) return;

  // ── young account gate ────────────────────────────────────────────────
  if (cfg.kickYoungAccounts && accountAge < cfg.minAccountAgeDays) {
    await punish(guild, member.id, {
      action: cfg.action === 'ban' ? 'ban' : 'kick',
      module: 'Anti-Raid',
      severity: 'high',
      reason: `Account is only ${accountAge.toFixed(1)} days old (minimum ${cfg.minAccountAgeDays}d)`,
    });
    return;
  }

  // ── join flood detection ──────────────────────────────────────────────
  const now = Date.now();
  const windowMs = cfg.joinWindow * 1000;
  const recent = (joins.get(guild.id) || []).filter((t) => now - t <= windowMs);
  recent.push(now);
  joins.set(guild.id, recent);

  if (recent.length >= cfg.joinThreshold && !isRaidActive(guild.id)) {
    raidUntil.set(guild.id, now + cfg.raidCooldown * 1000);
    joins.set(guild.id, []);

    logger.guard(`Raid detected in ${guild.name}: ${recent.length} joins / ${cfg.joinWindow}s`);

    await securityAlert(guild, {
      severity: 'critical',
      title: 'Raid detected',
      description: `**${recent.length} members** joined within **${cfg.joinWindow}s**. Raid mode is now active for **${formatDuration(cfg.raidCooldown * 1000)}**.`,
      fields: [
        { name: '⚡ New members will be', value: `**${cfg.action}**`, inline: true },
        { name: '🔒 Lockdown', value: cfg.lockdownOnRaid ? '✅ activated' : '➖ not configured', inline: true },
        { name: '📅 Latest account age', value: `${accountAge.toFixed(1)} days`, inline: true },
      ],
    });

    if (cfg.lockdownOnRaid) {
      await lockdown(guild, `Automatic lockdown – raid detected (${recent.length} joins / ${cfg.joinWindow}s)`);
    }
  }

  // ── raid mode: everything that joins now gets handled ─────────────────
  if (isRaidActive(guild.id)) {
    await punish(guild, member.id, {
      action: cfg.action,
      module: 'Anti-Raid',
      severity: 'high',
      reason: `Raid mode active (${raidSecondsLeft(guild.id)}s left) – join blocked`,
      timeoutMinutes: settings.antiSpam.timeoutMinutes,
      silent: true, // the raid alert already went out, don't flood the channel
    });
  }
}

function status(guildId) {
  return { active: isRaidActive(guildId), secondsLeft: raidSecondsLeft(guildId), joins: (joins.get(guildId) || []).length };
}

module.exports = { onJoin, isRaidActive, raidSecondsLeft, status };
