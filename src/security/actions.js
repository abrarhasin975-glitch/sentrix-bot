'use strict';
const { PermissionFlagsBits } = require('discord.js');
const config = require('../../config/default');
const store = require('../database');
const logger = require('../logger');
const events = require('./events');
const { securityAlert } = require('./alerts');
const { isWhitelisted } = require('../utils/permissions');
const { nameOf, moduleColor } = require('../utils/embeds');

const LABELS = {
  ban: 'Banned',
  kick: 'Kicked',
  timeout: 'Timed out',
  strip: 'Roles removed',
  none: 'No action taken',
};

const REQUIRED_PERMISSION = {
  ban: PermissionFlagsBits.BanMembers,
  kick: PermissionFlagsBits.KickMembers,
  timeout: PermissionFlagsBits.ModerateMembers,
  strip: PermissionFlagsBits.ManageRoles,
};

async function resolveMember(guild, userId) {
  return guild.members.cache.get(userId) || (await guild.members.fetch(userId).catch(() => null));
}

async function getMe(guild) {
  return guild.members.me || (await guild.members.fetchMe().catch(() => null));
}

/** Hard safety rails – the bot must never punish itself, the owner, or someone above it. */
async function canPunish(guild, member, action, userId) {
  const me = await getMe(guild);
  if (!me) return { ok: false, reason: 'Bot member could not be resolved' };

  const targetId = member ? member.id : userId;
  if (!targetId) return { ok: false, reason: 'Unknown target' };
  if (targetId === guild.client.user.id) return { ok: false, reason: 'Refusing to punish myself' };
  if (targetId === guild.ownerId) return { ok: false, reason: 'Target is the server owner' };

  // users who already left can still be banned by ID
  if (!member) {
    if (action === 'ban' && me.permissions.has(PermissionFlagsBits.BanMembers)) return { ok: true };
    return { ok: false, reason: 'Member is no longer in the server' };
  }

  if (member.roles.highest.position >= me.roles.highest.position) {
    return { ok: false, reason: 'Target role is equal to or higher than the bot role' };
  }
  const needed = REQUIRED_PERMISSION[action];
  if (needed && !me.permissions.has(needed)) {
    return { ok: false, reason: `Bot is missing the **${Object.keys(PermissionFlagsBits).find((k) => PermissionFlagsBits[k] === needed)}** permission` };
  }
  return { ok: true };
}

/**
 * Apply a punishment and report it to the alert channel.
 * @returns {Promise<{applied:string, blocked?:string, member:any}>}
 */
async function punish(guild, userId, opts = {}) {
  const settings = store.get(guild.id);
  const action = opts.action || 'kick';
  const module = opts.module || 'Guard';
  const severity = opts.severity || 'critical';
  const reason = `[${module}] ${opts.reason || 'Security violation'}`.slice(0, config.maxReasonLength);
  const member = await resolveMember(guild, userId);

  // Name only – no numeric IDs in anything the members can read.
  const user =
    member?.user ||
    guild.client?.users?.cache?.get(userId) ||
    (await guild.client?.users?.fetch(userId).catch(() => null));
  const targetName = nameOf(member || user);
  const avatar = user?.displayAvatarURL?.({ size: 128, extension: 'png' });

  if (isWhitelisted(guild, settings, member || userId)) {
    await securityAlert(guild, {
      severity: 'medium',
      title: `${module} · whitelisted`,
      description: `**${targetName}** matched a rule but is whitelisted, so nothing happened.`,
      fields: [{ name: '📄 Reason', value: `> ${opts.reason || 'n/a'}` }],
      thumbnail: avatar,
    });
    return { applied: 'none', blocked: 'whitelisted', member };
  }

  const baseFields = [
    { name: '👤 User', value: `**${targetName}**`, inline: true },
    { name: '🛡️ Module', value: module, inline: true },
    { name: '📄 Reason', value: `> ${(opts.reason || 'Security violation').slice(0, 900)}`, inline: false },
  ];
  if (opts.channelId) baseFields.push({ name: '💬 Channel', value: `<#${opts.channelId}>`, inline: true });

  if (action === 'none') {
    await securityAlert(guild, {
      severity,
      title: `${module} · threat detected`,
      description: `⚠️ No punishment is configured, this is an alert only.`,
      fields: baseFields,
      thumbnail: avatar,
      color: moduleColor(module),
    });
    return { applied: 'none', member };
  }

  const check = await canPunish(guild, member, action, userId);
  if (!check.ok) {
    logger.warn(`${module}: could not ${action} ${userId} in ${guild.name} – ${check.reason}`);
    await securityAlert(guild, {
      severity: 'high',
      title: `${module} · action blocked`,
      description: `Tried to **${action}** **${targetName}**, but Discord blocked it.\n> ${check.reason}`,
      fields: baseFields,
      thumbnail: avatar,
      color: moduleColor(module),
    });
    return { applied: 'none', blocked: check.reason, member };
  }

  try {
    switch (action) {
      case 'ban':
        await guild.members.ban(member ? member.id : userId, { reason, deleteMessageSeconds: 0 });
        break;
      case 'kick':
        await member.kick(reason);
        break;
      case 'timeout': {
        const minutes = Math.min(Math.max(Number(opts.timeoutMinutes) || settings.antiSpam.timeoutMinutes || 10, 1), 40_320);
        await member.timeout(minutes * 60_000, reason);
        break;
      }
      case 'strip': {
        // remove every role that carries dangerous permissions, keep cosmetic ones
        const all = Boolean(opts.stripAll);
        const dangerous = member.roles.cache.filter(
          (role) =>
            role.id !== guild.id &&
            !role.managed &&
            (all ||
              role.permissions.has(PermissionFlagsBits.Administrator) ||
              role.permissions.has(PermissionFlagsBits.ManageGuild) ||
              role.permissions.has(PermissionFlagsBits.ManageRoles) ||
              role.permissions.has(PermissionFlagsBits.ManageChannels) ||
              role.permissions.has(PermissionFlagsBits.BanMembers) ||
              role.permissions.has(PermissionFlagsBits.KickMembers))
        );
        if (dangerous.size) await member.roles.remove(dangerous, reason);
        break;
      }
      default:
        logger.warn(`Unknown punishment action "${action}" – falling back to alert only`);
    }
  } catch (err) {
    logger.error(`${module}: failed to ${action} ${userId} in ${guild.name}:`, err.message);
    await securityAlert(guild, {
      severity: 'high',
      title: `${module} · action failed`,
      description: `Could not **${action}** **${targetName}**: ${err.message}`,
      fields: baseFields,
      thumbnail: avatar,
      color: moduleColor(module),
    });
    return { applied: 'none', blocked: err.message, member };
  }

  logger.guard(`${module}: ${LABELS[action]} ${targetName} (${userId}) in ${guild.name}`);

  events.add({
    type: 'punishment',
    severity,
    guildId: guild.id,
    guildName: guild.name,
    module,
    title: `${module} · ${LABELS[action]}`,
    message: `${targetName} — ${(opts.reason || 'Security violation')
      .replace(/<@&\d+>/g, '@role')
      .replace(/<@!?\d+>/g, '@member')
      .replace(/<#\d+>/g, '#channel')
      .replace(/`\d{15,25}`/g, '')
      .slice(0, 200)}`,
  });

  // during a raid this would flood the alert channel, so it can be silenced
  if (opts.silent) return { applied: action, member };

  await securityAlert(guild, {
    severity,
    log: false,
    title: `${module} · ${LABELS[action]}`,
    description: `**${targetName}** was **${LABELS[action].toLowerCase()}** automatically.`,
    fields: [...baseFields, { name: '⚡ Punishment', value: `**${action}**`, inline: true }],
    thumbnail: avatar,
    color: moduleColor(module),
  });

  return { applied: action, member };
}

module.exports = { punish, canPunish, resolveMember, LABELS };
