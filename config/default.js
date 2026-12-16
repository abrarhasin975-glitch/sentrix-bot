const fs = require('node:fs');
const path = require('node:path');

/**
 * Seed list of filtered words. Servers can edit their own copy with:
 *   !automod word add <word>   /   !automod word remove <word>
 * Lines starting with # are ignored.
 */
function loadBadWords() {
  const file = path.join(__dirname, 'badwords.txt');
  try {
    return fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l && !l.startsWith('#'));
  } catch {
    return [];
  }
}

const BAD_WORDS = loadBadWords();

module.exports = {
  name: 'Sentinel Guard',

  // Fallback prefix when a guild has no custom prefix yet
  prefix: process.env.DEFAULT_PREFIX || '!',

  /**
   * Every guild starts with a full copy of this object.
   * Adding new keys here is safe – existing data is merged with these
   * defaults on startup (see src/database.js).
   */
  defaults: {
    prefix: process.env.DEFAULT_PREFIX || '!',

    // Master switch. When false, no protection module runs (commands still work).
    guard: true,

    // Where alerts / audit logs are delivered
    channels: {
      log: null, // audit log channel
      alert: null, // security alert channel (falls back to log)
    },

    whitelist: {
      users: [], // trusted users (never punished)
      roles: [], // trusted roles (never punished)
    },

    antiRaid: {
      enabled: true,
      joinThreshold: 8, // joins needed to call it a raid
      joinWindow: 15, // seconds
      action: 'kick', // kick | ban | timeout | none
      raidCooldown: 120, // seconds the raid mode stays active
      kickYoungAccounts: false,
      minAccountAgeDays: 7, // accounts younger than this are blocked when enabled
      lockdownOnRaid: true,
      alertOnJoin: false, // log every join in the log channel
    },

    antiNuke: {
      enabled: true,
      threshold: 5, // weighted destructive actions allowed in the window
      window: 15, // seconds
      action: 'ban', // ban | kick | timeout | none
      punishBots: true, // also punish bots that nuke
      alertOnEveryAction: false, // log every destructive action, not only blocks
      protectPermissions: true, // monitor Administrator / Manage* grants
      punishPermissionAbuse: false, // also punish the actor for repeated permission abuse
      roleGuard: true, // only whitelisted members may touch roles
      roleGuardAction: 'kick', // kick = remove the actor, strip = remove every role
    },

    antiSpam: {
      enabled: true,
      maxMessages: 6, // messages per window
      window: 5, // seconds
      duplicateLimit: 3, // identical messages before action
      maxMentions: 6,
      maxEmojis: 15,
      action: 'timeout', // timeout | kick | ban | none
      timeoutMinutes: 10,
      antiInvite: true, // block discord.gg invites
      antiCaps: true, // shouty messages
    },

    antiScam: {
      enabled: true,
      action: 'timeout', // timeout | kick | ban | none  (timeout avoids false-positive bans)
      deleteMessage: true,
      scanLinks: true,
    },

    automod: {
      enabled: true,
      action: 'delete', // delete | timeout | kick | ban
      timeoutMinutes: 5,
      words: BAD_WORDS,
    },
  },

  colors: {
    brand: 0x5865f2,
    success: 0x57f287,
    warning: 0xfee75c,
    danger: 0xed4245,
    info: 0x3498db,
    muted: 0x2b2d31,
  },

  // Severity -> colour used by the alert system
  severityColors: {
    critical: 0xed4245,
    high: 0xff7a45,
    medium: 0xfee75c,
    low: 0x57f287,
    info: 0x3498db,
  },

  // How long a punishment reason may be before Discord rejects it
  maxReasonLength: 480,
};
