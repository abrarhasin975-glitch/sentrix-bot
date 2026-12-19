'use strict';
const { AuditLogEvent } = require('discord.js');
const store = require('../database');
const logger = require('../logger');
const { punish, resolveMember } = require('./actions');
const { securityAlert, auditLog } = require('./alerts');
const { isWhitelisted } = require('../utils/permissions');
const { nameOf } = require('../utils/embeds');
const { bump, reset } = require('./buckets');
const roleGuard = require('./roleGuard');

const ACTION_NAMES = {};
for (const [key, value] of Object.entries(AuditLogEvent)) {
  if (typeof value === 'number') ACTION_NAMES[value] = key;
}

/**
 * Destructive actions and how many "points" they are worth.
 * When an executor reaches the configured threshold inside the window,
 * they get punished. Whitelisted users are never counted.
 */
const WATCHED = new Map();
function watch(type, weight, label) {
  if (typeof type === 'number') WATCHED.set(type, { weight, label });
}

watch(AuditLogEvent.ChannelDelete, 2, 'channel deleted');
watch(AuditLogEvent.RoleDelete, 2, 'role deleted');
watch(AuditLogEvent.MemberBanAdd, 2, 'member banned');
watch(AuditLogEvent.MemberKick, 2, 'member kicked');
watch(AuditLogEvent.MemberPrune, 3, 'members pruned');
watch(AuditLogEvent.BotAdd, 3, 'bot added');
watch(AuditLogEvent.WebhookCreate, 1, 'webhook created');
watch(AuditLogEvent.WebhookDelete, 1, 'webhook deleted');
watch(AuditLogEvent.EmojiDelete, 1, 'emoji deleted');
watch(AuditLogEvent.StickerDelete, 1, 'sticker deleted');
watch(AuditLogEvent.ThreadDelete, 1, 'thread deleted');
watch(AuditLogEvent.GuildUpdate, 1, 'server renamed / icon changed');
watch(AuditLogEvent.IntegrationCreate, 2, 'integration created');
watch(AuditLogEvent.AutoModerationRuleDelete, 2, 'automod rule deleted');

/** Entry types that are written to the audit log channel (noise excluded). */
const LOGGABLE = new Set([
  ...WATCHED.keys(),
  AuditLogEvent.ChannelCreate,
  AuditLogEvent.ChannelUpdate,
  AuditLogEvent.RoleCreate,
  AuditLogEvent.RoleUpdate,
  AuditLogEvent.MemberUpdate,
  AuditLogEvent.MemberRoleUpdate,
  AuditLogEvent.InviteCreate,
  AuditLogEvent.InviteDelete,
  AuditLogEvent.WebhookUpdate,
  AuditLogEvent.EmojiCreate,
  AuditLogEvent.ThreadCreate,
  AuditLogEvent.ThreadUpdate,
  AuditLogEvent.AutoModerationRuleCreate,
  AuditLogEvent.AutoModerationRuleUpdate,
]);

function humanize(action) {
  const name = ACTION_NAMES[action] || `Action ${action}`;
  return name.replace(/([a-z])([A-Z])/g, '$1 $2');
}

function targetString(entry) {
  const target = entry.target;
  if (!target) return 'Unknown';
  if (typeof target === 'string') return target;
  if (target.name) return `**${target.name}**`;
  if (target.user) return `**${nameOf(target.user)}**`;
  if (target.tag) return `**${String(target.tag).split('#')[0]}**`;
  return 'Unknown';
}

/** Colour + icon by audit-action kind. */
function actionStyle(action) {
  const name = humanize(action);
  if (/delete|ban|kick|prune/i.test(name)) return { icon: '🗑️', color: 0xed4245 };
  if (/create|add|join/i.test(name)) return { icon: '✨', color: 0x57f287 };
  if (/update|edit/i.test(name)) return { icon: '✏️', color: 0x3498db };
  return { icon: '📋', color: 0x5865f2 };
}

function changesString(entry) {
  if (!Array.isArray(entry.changes) || !entry.changes.length) return null;
  const keys = entry.changes.map((c) => c.key).filter((k) => k && !k.startsWith('$'));
  return keys.length ? keys.slice(0, 6).join(', ') : null;
}

/**
 * Called from the `auditLogEntryCreate` gateway event for every new entry.
 */
async function handleEntry(entry, guild, client) {
  const settings = store.get(guild.id);
  if (!settings.guard) return;
  if (!entry.executorId) return;

  const executor = await resolveMember(guild, entry.executorId);
  const actor = nameOf(executor || entry.executor);

  if (settings.channels.log && LOGGABLE.has(entry.action)) {
    const style = actionStyle(entry.action);
    await auditLog(guild, {
      title: `${style.icon} ${humanize(entry.action)}`,
      color: style.color,
      description: `Performed by **${actor}**${entry.reason ? `\n> 📝 ${entry.reason}` : ''}`,
      thumbnail: entry.executor?.displayAvatarURL?.({ size: 64, extension: 'png' }),
      fields: [
        { name: '👤 Actor', value: `**${actor}**`, inline: true },
        { name: '🎯 Target', value: targetString(entry), inline: true },
        { name: '🔧 Changes', value: changesString(entry) || '—', inline: true },
      ],
    });
  }

  // our own actions are written to the audit log, but never counted as a threat
  if (entry.executorId === client.user.id) return;

  // Strict role guard: non-whitelisted members may not touch roles at all.
  // Runs even when the anti-nuke point counter is switched off, because the
  // whitelist rule is an access rule, not a rate limit.
  // Handled entries return true so the point counter does not punish twice.
  if (await roleGuard.handle(entry, guild, settings, client)) return;

  if (!settings.antiNuke.enabled) return;

  const meta = WATCHED.get(entry.action);
  if (!meta) return;

  if (isWhitelisted(guild, settings, executor || entry.executorId)) return;
  if (executor && executor.user.bot && !settings.antiNuke.punishBots) return;

  const windowMs = settings.antiNuke.window * 1000;
  const score = bump(guild.id, entry.executorId, meta.weight, windowMs);

  if (settings.antiNuke.alertOnEveryAction) {
    await securityAlert(guild, {
      severity: 'medium',
      title: 'Destructive action detected',
      description: `**${actor}** performed **${meta.label}**.`,
      fields: [
        { name: '👤 Actor', value: `**${actor}**`, inline: true },
        { name: '🎯 Target', value: targetString(entry), inline: true },
        { name: '⚡ Points', value: `**${score}** / ${settings.antiNuke.threshold}`, inline: true },
      ],
    });
  }

  if (score >= settings.antiNuke.threshold) {
    reset(guild.id, entry.executorId);
    logger.guard(`Anti-Nuke triggered: ${actor} (${score} points) in ${guild.name}`);
    await punish(guild, entry.executorId, {
      action: settings.antiNuke.action,
      module: 'Anti-Nuke',
      severity: 'critical',
      reason: `Destructive activity: ${score} point(s) within ${settings.antiNuke.window}s (last: ${meta.label})`,
      timeoutMinutes: settings.antiSpam.timeoutMinutes,
    });
  }
}

module.exports = { handleEntry, humanize, targetString, WATCHED };
