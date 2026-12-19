'use strict';
const { PermissionFlagsBits, AuditLogEvent } = require('discord.js');
const store = require('../database');
const logger = require('../logger');
const { findExecutor } = require('../utils/audit');
const { isWhitelisted } = require('../utils/permissions');
const { securityAlert } = require('./alerts');
const { bump } = require('./buckets');
const { punish, resolveMember } = require('./actions');
const { nameOf, moduleColor } = require('../utils/embeds');

const DANGEROUS = [
  [PermissionFlagsBits.Administrator, 'Administrator'],
  [PermissionFlagsBits.ManageGuild, 'Manage Server'],
  [PermissionFlagsBits.ManageRoles, 'Manage Roles'],
  [PermissionFlagsBits.ManageChannels, 'Manage Channels'],
  [PermissionFlagsBits.BanMembers, 'Ban Members'],
  [PermissionFlagsBits.KickMembers, 'Kick Members'],
  [PermissionFlagsBits.ManageWebhooks, 'Manage Webhooks'],
];

const DANGEROUS_BITS = DANGEROUS.reduce((acc, [bit]) => acc | bit, 0n);

function dangerousIn(permissions) {
  if (!permissions) return [];
  if (typeof permissions.has === 'function') {
    return DANGEROUS.filter(([bit]) => permissions.has(bit)).map(([, name]) => name);
  }
  if (Array.isArray(permissions)) {
    const names = permissions.map((entry) => String(entry).toLowerCase());
    return DANGEROUS.filter(([, name]) => names.includes(name.toLowerCase())).map(([, name]) => name);
  }
  try {
    const bits = BigInt(permissions.bitfield ?? permissions);
    return DANGEROUS.filter(([bit]) => (bits & bit) === bit).map(([, name]) => name);
  } catch {
    return [];
  }
}

function activeSettings(guild) {
  const settings = store.get(guild.id);
  if (!settings.guard) return null;
  if (!settings.antiNuke.enabled || !settings.antiNuke.protectPermissions) return null;
  return settings;
}

async function respond(guild, settings, { executorId, description, revert, targetLabel }) {
  if (!executorId || executorId === guild.client.user.id) return;

  const executor = await resolveMember(guild, executorId);
  const actor = nameOf(executor);

  if (isWhitelisted(guild, settings, executor || executorId)) {
    logger.debug(`Permission monitor: ${actor} is whitelisted, skipping`);
    return;
  }

  await securityAlert(guild, {
    severity: 'high',
    title: 'Permission escalation detected',
    description: `**${actor}** ${description}.`,
    thumbnail: executor?.user?.displayAvatarURL?.({ size: 96, extension: 'png' }),
    color: moduleColor('Permission'),
    fields: [
      { name: '👤 Actor', value: `**${actor}**`, inline: true },
      { name: '🎯 Target', value: targetLabel || 'Unknown', inline: true },
      { name: '♻️ Auto revert', value: revert ? '✅ reverted' : '❌ no', inline: true },
      { name: '💡 Advice', value: 'If this was a legitimate change, whitelist that member from the dashboard.', inline: false },
    ],
  });

  if (revert) {
    try {
      await revert();
    } catch (err) {
      logger.warn(`Permission monitor: revert failed in ${guild.name}: ${err.message}`);
    }
  }

  const score = bump(guild.id, executorId, 3, settings.antiNuke.window * 1000);

  if (settings.antiNuke.punishPermissionAbuse && score >= settings.antiNuke.threshold) {
    await punish(guild, executorId, {
      action: settings.antiNuke.action,
      module: 'Permission Monitor',
      severity: 'critical',
      reason: `Repeated permission abuse (${score} points): ${description}`,
      timeoutMinutes: settings.antiSpam.timeoutMinutes,
    });
  }
}

/** New role that already carries dangerous permissions. */
async function onRoleCreate(role) {
  const settings = activeSettings(role.guild);
  if (!settings) return;
  // The strict role guard (src/security/roleGuard.js) already kicks whoever
  // touched the role, so do not double-handle the same action here.
  if (settings.antiNuke.roleGuard) return;
  const dangerous = dangerousIn(role.permissions);
  if (!dangerous.length) return;

  const found = await findExecutor(role.guild, AuditLogEvent.RoleCreate, role.id);
  if (!found) return;

  await respond(role.guild, settings, {
    executorId: found.executorId,
    description: `created role **${role.name}** with ${dangerous.join(', ')}`,
    targetLabel: `**@${role.name}**`,
    revert: async () => {
      if (role.managed || !role.editable) return;
      await role.setPermissions(role.permissions.remove(DANGEROUS_BITS), 'Security: unauthorised role permissions');
    },
  });
}

/** Existing role gained dangerous permissions. */
async function onRoleUpdate(oldRole, newRole) {
  const settings = activeSettings(newRole.guild);
  if (!settings) return;
  if (settings.antiNuke.roleGuard) return; // handled by the strict role guard

  const added = newRole.permissions.bitfield & ~oldRole.permissions.bitfield;
  const addedDangerous = DANGEROUS.filter(([bit]) => (added & bit) === bit).map(([, name]) => name);
  if (!addedDangerous.length) return;

  const found = await findExecutor(newRole.guild, AuditLogEvent.RoleUpdate, newRole.id);
  if (!found) return;

  await respond(newRole.guild, settings, {
    executorId: found.executorId,
    description: `gave **${addedDangerous.join(', ')}** to role **${newRole.name}**`,
    targetLabel: `**@${newRole.name}**`,
    revert: async () => {
      if (!newRole.editable) return;
      await newRole.setPermissions(newRole.permissions.remove(DANGEROUS_BITS), 'Security: unauthorised permission grant');
    },
  });
}

/** Member received a role that grants dangerous permissions. */
async function onMemberRoles(oldMember, newMember) {
  const settings = activeSettings(newMember.guild);
  if (!settings) return;

  const addedRoles = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id) && !role.managed);
  if (!addedRoles.size) return;

  const dangerousRoles = addedRoles.filter((role) => (role.permissions.bitfield & DANGEROUS_BITS) !== 0n);
  if (!dangerousRoles.size) return;

  const found = await findExecutor(newMember.guild, AuditLogEvent.MemberRoleUpdate, newMember.id);
  if (!found) return;

  const names = dangerousRoles.map((r) => `\`${r.name}\``).join(', ');

  await respond(newMember.guild, settings, {
    executorId: found.executorId,
    description: `gave ${names} to **${nameOf(newMember)}** (grants elevated permissions)`,
    targetLabel: `**${nameOf(newMember)}**`,
    revert: async () => {
      await newMember.roles.remove(dangerousRoles, 'Security: unauthorised role grant');
    },
  });
}

module.exports = { onRoleCreate, onRoleUpdate, onMemberRoles, dangerousIn, DANGEROUS };
