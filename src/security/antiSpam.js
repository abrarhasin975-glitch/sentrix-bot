'use strict';

/**
 * Anti-spam heuristics. Everything is in-memory (per process) which is fine
 * for a single-instance free host.
 */

const history = new Map(); // "guildId:userId" -> { times:[], texts:[] }
const INVITE_RE = /(?:discord\.gg|discord(?:app)?\.com\/invite|discord\.me|dsc\.gg|dis\.gd|\.gg)\/[A-Za-z0-9-]{2,}/i;
const EMOJI_RE = /<a?:\w{2,}:\d{5,}>|\p{Extended_Pictographic}/gu;

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[\s\u200b]+/g, ' ')
    .trim();
}

function countEmojis(text) {
  const matches = String(text || '').match(EMOJI_RE);
  return matches ? matches.length : 0;
}

function capsRatio(text) {
  const letters = String(text || '').replace(/[^A-Za-z]/g, '');
  if (letters.length < 12) return 0;
  const upper = letters.replace(/[^A-Z]/g, '').length;
  return upper / letters.length;
}

/**
 * @returns {null | { type:string, reason:string, delete?:boolean, action:string, timeoutMinutes?:number }}
 */
function evaluate(message, settings) {
  const cfg = settings.antiSpam;
  if (!cfg || !cfg.enabled) return null;

  const content = message.content || '';
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const windowMs = Math.max(1, cfg.window) * 1000;
  const entry = history.get(key) || { times: [], texts: [] };

  entry.times = entry.times.filter((t) => now - t <= windowMs);
  entry.texts = entry.texts.filter((t) => now - t.text <= Math.max(windowMs, 30_000));
  entry.times.push(now);
  if (content) entry.texts.push({ text: normalize(content), text2: content, time: now });
  history.set(key, entry);

  const mentionCount = message.mentions.users.size + message.mentions.roles.size;

  if (mentionCount > cfg.maxMentions) {
    return {
      type: 'mass-mention',
      reason: `Mass mention (${mentionCount} mentions)`,
      action: cfg.action,
      timeoutMinutes: cfg.timeoutMinutes,
      delete: true,
    };
  }

  if (content.length > 12 && capsRatio(content) > 0.7) {
    return { type: 'caps', reason: 'Excessive caps', action: 'none', delete: true };
  }

  if (countEmojis(content) > cfg.maxEmojis) {
    return {
      type: 'emoji-spam',
      reason: `Emoji spam (${countEmojis(content)} emojis)`,
      action: cfg.action,
      timeoutMinutes: cfg.timeoutMinutes,
      delete: true,
    };
  }

  if (cfg.antiInvite && INVITE_RE.test(content)) {
    return {
      type: 'invite',
      reason: 'Unauthorised invite link',
      action: cfg.action,
      timeoutMinutes: cfg.timeoutMinutes,
      delete: true,
    };
  }

  if (content) {
    const normalized = normalize(content);
    const duplicates = entry.texts.filter((t) => t.text === normalized).length;
    if (duplicates >= Math.max(2, cfg.duplicateLimit)) {
      return {
        type: 'duplicate',
        reason: `Repeated message x${duplicates}`,
        action: cfg.action,
        timeoutMinutes: cfg.timeoutMinutes,
        delete: true,
      };
    }
  }

  if (entry.times.length > cfg.maxMessages) {
    return {
      type: 'flood',
      reason: `Message flood (${entry.times.length} in ${cfg.window}s)`,
      action: cfg.action,
      timeoutMinutes: cfg.timeoutMinutes,
      delete: true,
    };
  }

  return null;
}

function clearUser(guildId, userId) {
  history.delete(`${guildId}:${userId}`);
}

// memory housekeeping
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of history) {
    entry.times = entry.times.filter((t) => now - t <= 60_000);
    if (!entry.times.length) history.delete(key);
  }
}, 120_000);
if (sweeper.unref) sweeper.unref();

module.exports = { evaluate, clearUser, INVITE_RE, countEmojis, capsRatio };
