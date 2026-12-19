'use strict';
const { AuditLogEvent } = require('discord.js');
const logger = require('../logger');
const { isWhitelisted } = require('../utils/permissions');
const { punish, resolveMember } = require('./actions');
const { nameOf } = require('../utils/embeds');

/**
 * Strict role guard.
 *
 * Whitelisted members (and the server owner / bot developers) may create,
 * edit, move or delete roles freely. Everybody else is kicked the moment the
 * audit log shows them touching a role, and the change is rolled back where
 * Discord lets us.
 *
 * Toggle: settings.antiNuke.roleGuard (dashboard → Anti-Nuke → "Role changes").
 */
const KINDS = new Map([
  [AuditLogEvent.RoleCreate, 'created'],
  [AuditLogEvent.RoleUpdate, 'edited'],
  [AuditLogEvent.RoleDelete, 'deleted'],
  [AuditLogEvent.RolePositionUpdate, 'moved'],
  [AuditLogEvent.MemberRoleUpdate, 'assigned a role to somebody'],
]);

const ROLE_KINDS = new Set(['created', 'edited', 'deleted', 'moved']);

/** One kick per actor per minute – a single role delete produces many audit entries. */
const RECENT = new Map();
const DEDUPE_MS = 60_000;

function toBits(value) {
  if (value == null) return null;
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(value);
  if (typeof value === 'string') {
    if (/^\d+$/.test(value)) return BigInt(value);
    return null;
  }
  if (typeof value.bitfield === 'bigint') return value.bitfield;
  if (typeof value.bitfield === 'number') return BigInt(value.bitfield);
  return null;
}

async function fetchRole(guild, roleId) {
  if (!roleId) return null;
  return guild.roles.cache.get(roleId) || (await guild.roles.fetch(roleId).catch(() => null));
}

/** A newly created role is removed again. */
async function revertCreate(guild, roleId) {
  const role = await fetchRole(guild, roleId);
  if (!role || role.managed || !role.editable) return null;
  try {
    await role.delete('Security: role created without whitelist permission');
    return `deleted \`${role.name}\``;
  } catch (err) {
    logger.warn(`Role guard: could not delete role ${roleId} in ${guild.name}: ${err.message}`);
    return null;
  }
}

/** Permission changes are put back to their previous value. */
async function revertUpdate(guild, entry) {
  const change = (entry.changes || []).find((item) => item.key === 'permissions');
  const oldBits = change ? toBits(change.old) : null;
  if (oldBits === null) return null;

  const role = await fetchRole(guild, entry.targetId);
  if (!role || role.managed || !role.editable) return null;
  try {
    await role.setPermissions(oldBits, 'Security: unauthorised role permission change');
    return `permissions restored on \`${role.name}\``;
  } catch (err) {
    logger.warn(`Role guard: could not restore role ${entry.targetId} in ${guild.name}: ${err.message}`);
    return null;
  }
}

/** Member role add/remove changes are reversed best-effort. */
async function revertMemberRoles(guild, entry) {
  const member = await resolveMember(guild, entry.targetId);
  if (!member) return null;
  const me = guild.members.me;
  if (!me) return null;

  const added = [];
  const removed = [];
  for (const change of entry.changes || []) {
    for (const role of change.new || []) if (role && role.id) added.push(role.id);
    for (const role of change.old || []) if (role && role.id) removed.push(role.id);
  }
  const restore = removed.filter((id) => {
    const role = guild.roles.cache.get(id);
    return role && !role.managed && role.editable && me.roles.highest.position > role.position;
  });
  const undo = added.filter((id) => {
    const role = guild.roles.cache.get(id);
    return role && !role.managed && role.editable && me.roles.highest.position > role.position;
  });

  const done = [];
  try {
    if (undo.length) {
      await member.roles.remove(undo, 'Security: unauthorised role change');
      done.push(`removed ${undo.map((id) => `\`${guild.roles.cache.get(id)?.name || id}\``).join(', ')}`);
    }
    if (restore.length) {
      await member.roles.add(restore, 'Security: unauthorised role change');
      done.push(`restored ${restore.map((id) => `\`${guild.roles.cache.get(id)?.name || id}\``).join(', ')}`);
    }
  } catch (err) {
    logger.warn(`Role guard: could not restore roles of ${entry.targetId} in ${guild.name}: ${err.message}`);
  }
  return done.length ? done.join('; ') : null;
}

/**
 * @returns {Promise<boolean>} true when the entry was a role change we handled
 *   (so the anti-nuke point counter should not also punish the same action).
 */
async function handle(entry, guild, settings, client) {
  const kind = KINDS.get(entry.action);
  if (!kind) return false;
  if (!settings.antiNuke || !settings.antiNuke.roleGuard) return false;
  if (!entry.executorId) return false;
  if (entry.executorId === client.user.id) return false;
  // Onboarding / self-assigned roles show up as "member changed their own
  // roles" — that is not somebody handing out power, so leave it alone.
  if (entry.action === AuditLogEvent.MemberRoleUpdate && entry.executorId === entry.targetId) return false;

  const executor = await resolveMember(guild, entry.executorId);
  if (isWhitelisted(guild, settings, executor || entry.executorId)) return false;
  if (executor && executor.user.bot && !settings.antiNuke.punishBots) return false;

  const actor = nameOf(executor || entry.executor);
  let roleLabel;
  if (ROLE_KINDS.has(kind)) {
    const role = await fetchRole(guild, entry.targetId);
    roleLabel = role ? `**@${role.name}**` : 'a role';
  } else {
    const targetMember = entry.targetId ? await resolveMember(guild, entry.targetId) : null;
    roleLabel = targetMember ? `**${nameOf(targetMember)}**` : 'a member';
  }

  logger.guard(`Role guard: ${actor} ${kind} ${roleLabel} in ${guild.name}`);

  const last = RECENT.get(entry.executorId) || 0;
  if (Date.now() - last < DEDUPE_MS) return true;
  RECENT.set(entry.executorId, Date.now());
  setTimeout(() => RECENT.delete(entry.executorId), DEDUPE_MS * 2).unref?.();

  let rollback = null;
  if (kind === 'created') rollback = await revertCreate(guild, entry.targetId);
  else if (kind === 'edited') rollback = await revertUpdate(guild, entry);
  else if (kind === 'assigned a role to somebody') rollback = await revertMemberRoles(guild, entry);

  const guardAction = settings.antiNuke.roleGuardAction === 'strip' ? 'strip' : 'kick';

  await punish(guild, entry.executorId, {
    action: guardAction,
    stripAll: true,
    module: 'Role Guard',
    severity: 'critical',
    reason: `Role change without whitelist permission — ${kind} ${roleLabel}${rollback ? ` (rollback: ${rollback})` : ''}${
      guardAction === 'strip' ? ' — all roles removed' : ''
    }`,
  });

  return true;
}

module.exports = { handle, KINDS };
