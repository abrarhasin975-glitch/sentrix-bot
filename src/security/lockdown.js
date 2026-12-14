'use strict';
const { PermissionFlagsBits } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const logger = require('../logger');
const { securityAlert, auditLog } = require('./alerts');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
const FILE = path.join(DATA_DIR, 'lockdown.json');

/** guildId -> [{ channelId, allow, deny }] (bitfields as strings) */
let snapshots = load();

function load() {
  try {
    if (fs.existsSync(FILE)) return JSON.parse(fs.readFileSync(FILE, 'utf8') || '{}');
  } catch (err) {
    logger.warn('Could not read lockdown snapshot, starting fresh:', err.message);
  }
  return {};
}

function persist() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(snapshots, null, 2));
  } catch (err) {
    logger.warn('Could not persist lockdown snapshot:', err.message);
  }
}

function isLocked(guildId) {
  return Array.isArray(snapshots[guildId]);
}

function textChannels(guild) {
  return [...guild.channels.cache.values()].filter((c) => c.isTextBased() && !c.isThread());
}

/**
 * Freeze every text channel for @everyone and remember the previous state
 * so it can be restored exactly.
 */
async function lockdown(guild, reason = 'Security lockdown') {
  if (isLocked(guild.id)) return { already: true, channels: snapshots[guild.id].length };

  const saved = [];
  const channels = textChannels(guild);

  for (const channel of channels) {
    const overwrite = channel.permissionOverwrites.cache.get(guild.id);
    saved.push({
      channelId: channel.id,
      allow: overwrite ? overwrite.allow.bitfield.toString() : '0',
      deny: overwrite ? overwrite.deny.bitfield.toString() : '0',
    });
  }

  // store the snapshot before touching anything – if we crash half way we can still restore
  snapshots[guild.id] = saved;
  persist();

  let changed = 0;
  const freeze = Object.fromEntries(LOCKED_BITS.map(([name]) => [name, false]));
  for (const channel of channels) {
    try {
      await channel.permissionOverwrites.edit(guild.roles.everyone, freeze, { reason });
      changed += 1;
    } catch (err) {
      logger.debug(`Lockdown: could not lock #${channel.name}: ${err.message}`);
    }
  }

  await securityAlert(guild, {
    severity: 'critical',
    title: 'Server lockdown activated',
    description: '`@everyone` can no longer send messages in any text channel.',
    fields: [
      { name: 'Channels locked', value: String(changed), inline: true },
      { name: 'Reason', value: reason.slice(0, 500), inline: false },
      { name: 'To undo', value: 'Run `unlock` / `/lockdown off` once the threat is handled.', inline: false },
    ],
  });

  return { already: false, channels: changed };
}

const LOCKED_BITS = [
  ['SendMessages', PermissionFlagsBits.SendMessages],
  ['SendMessagesInThreads', PermissionFlagsBits.SendMessagesInThreads],
  ['AddReactions', PermissionFlagsBits.AddReactions],
  ['CreatePublicThreads', PermissionFlagsBits.CreatePublicThreads],
  ['CreatePrivateThreads', PermissionFlagsBits.CreatePrivateThreads],
];

async function unlock(guild, reason = 'Lockdown lifted') {
  if (!isLocked(guild.id)) return { wasLocked: false, channels: 0 };
  const saved = snapshots[guild.id];

  let changed = 0;
  for (const entry of saved) {
    const channel = guild.channels.cache.get(entry.channelId) || (await guild.channels.fetch(entry.channelId).catch(() => null));
    if (!channel) continue;
    try {
      const allow = BigInt(entry.allow);
      const deny = BigInt(entry.deny);
      const patch = {};
      for (const [name, bit] of LOCKED_BITS) {
        const wasDenied = (deny & bit) !== 0n;
        const wasAllowed = (allow & bit) !== 0n;
        patch[name] = wasDenied ? false : wasAllowed ? true : null;
      }
      await channel.permissionOverwrites.edit(guild.roles.everyone, patch, { reason });
      changed += 1;
    } catch (err) {
      logger.debug(`Unlock: could not restore #${channel.name}: ${err.message}`);
    }
  }

  delete snapshots[guild.id];
  persist();

  await auditLog(guild, {
    title: '🔓 Server lockdown lifted',
    description: `Restored channel permissions on ${changed} channel(s).`,
    fields: [{ name: 'Reason', value: reason.slice(0, 500) }],
  });

  return { wasLocked: true, channels: changed };
}

module.exports = { lockdown, unlock, isLocked };
