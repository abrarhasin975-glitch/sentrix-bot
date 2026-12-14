'use strict';

/**
 * Content scanning: scam / phishing links + the configurable bad word list.
 * Returns the first (highest priority) match, or null.
 */

const SCAM_PATTERNS = [
  { re: /\b(?:free|claim|gift|gifts|giveaway|drop)\b[^.!?]{0,30}\b(?:nitro|steam|robux|v-?bucks|gift\s?card|airdrop|crypto|btc|eth|usdt)\b/i, label: 'free-nitro/steam lure' },
  { re: /\b(?:nitro|steam|robux|airdrop|vbucks)\b[^.!?]{0,30}\b(?:free|gift|claim|giveaway|drop)\b/i, label: 'free-nitro/steam lure' },
  { re: /\b\d+\s?(?:months?|years?)\s+of\s+(?:discord\s+)?nitro\b/i, label: 'nitro gift claim' },
  { re: /\b(?:discord|steam|valorant|fortnite)\s?gift\b/i, label: 'fake gift' },
  { re: /\b(?:double|triple)\s+your\s+(?:btc|eth|crypto|money|usdt)\b/i, label: 'crypto doubler' },
  { re: /\b(?:crypto|btc|eth|usdt)\s+(?:giveaway|airdrop|doubler|mining)\b/i, label: 'crypto scam' },
  { re: /\b(?:hack(?:ed)?|free)\s+(?:accounts?|followers|subscribers|robux|gems)\b/i, label: 'free accounts scam' },
  { re: /\b(?:you(?:'ve| have)?\s+been\s+selected|congratulations[,! ]+you\s+won)\b/i, label: 'prize scam' },
  { re: /\b(?:click|tap|press)\s+(?:the\s+)?(?:link|here)\b[^.!?]{0,30}\b(?:nitro|gift|free|claim|verify)\b/i, label: 'phishing lure' },
  { re: /\b(?:verify|confirm)\s+your\s+(?:account|wallet|login|identity)\b/i, label: 'credential phishing' },
  { re: /\b(?:connect|sync)\s+your\s+wallet\b/i, label: 'wallet drainer' },
  { re: /@everyone[^.!?]{0,40}\b(?:nitro|steam\s?gift|robux|airdrop|crypto|discord\s?gift)\b/i, label: 'mention + scam link' },
  { re: /@here[^.!?]{0,40}\b(?:nitro|steam\s?gift|robux|airdrop|crypto|discord\s?gift)\b/i, label: 'mention + scam link' },
  { re: /\b(?:onlyfans|nsfw)\b[^.!?]{0,25}\b(?:leaks?|free|18\+)\b/i, label: 'nsfw lure' },
  { re: /\b(?:steamcommunit|steamcommunl|discordgift|discordappgift|dlscord|discorcl)\w*/i, label: 'known phishing domain' },
  { re: /\b(?:t\.me|telegram)\/[a-z0-9_]+.{0,20}\b(?:hack|free|nitro|earn|money|investment)\b/i, label: 'telegram scam' },
];

const PHISHING_DOMAIN_PARTS = [
  'discordgift',
  'discord-gift',
  'discordnitro',
  'discord-nitro',
  'nitrogift',
  'nitro-drop',
  'free-nitro',
  'claim-nitro',
  'gift-nitro',
  'steamcommunlty',
  'steamcommunity-gift',
  'dlscord',
  'discorcl',
  'dicsord',
  'discrod',
  'discordapp.gift',
  'discord-airdrop',
  'csgo-skins',
  'skin-gift',
  'gift-claim',
  'qift',
];

const URL_RE = /(?:https?:\/\/|www\.)[^\s<>()"'`]+/gi;
const SCAM_LINK_KEYWORDS = /(?:nitro|free|gift|claim|steam|airdrop|robux|giveaway|verify)/i;

const wordCache = { key: null, regex: null };

function buildWordRegex(words) {
  const clean = (words || []).map((w) => String(w).toLowerCase().trim()).filter(Boolean);
  const key = clean.join('|');
  if (wordCache.key === key) return wordCache.regex;

  let regex = null;
  if (clean.length) {
    const escaped = clean.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    try {
      regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
    } catch {
      regex = new RegExp(escaped.join('|'), 'i');
    }
  }

  wordCache.key = key;
  wordCache.regex = regex;
  return regex;
}

/** De-obfuscate common leetspeak / spacing tricks. */
function normalize(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/4/g, 'a')
    .replace(/3/g, 'e')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a');
}

function extractHosts(text) {
  const hosts = [];
  const matches = String(text || '').match(URL_RE) || [];
  for (const url of matches) {
    const host = url
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[/?#:]/)[0]
      .toLowerCase();
    if (host.includes('.')) hosts.push(host);
  }
  return hosts;
}

/** @returns {{label:string, kind:'pattern'|'link'}|null} */
function scanScam(content, { scanLinks = true } = {}) {
  if (!content) return null;
  const text = normalize(content);

  for (const { re, label } of SCAM_PATTERNS) {
    if (re.test(text) || re.test(content)) return { label, kind: 'pattern' };
  }

  if (scanLinks) {
    const hosts = extractHosts(content);
    for (const host of hosts) {
      if (PHISHING_DOMAIN_PARTS.some((part) => host.includes(part))) {
        return { label: `known phishing host \`${host}\``, kind: 'link' };
      }
    }
    if (hosts.length && SCAM_LINK_KEYWORDS.test(content) && /(?:nitro|steam|gift|claim|airdrop|robux)/i.test(content)) {
      return { label: 'suspicious link + reward wording', kind: 'link' };
    }
  }

  return null;
}

function scanWords(content, words) {
  const regex = buildWordRegex(words);
  if (!regex) return null;
  const match = regex.exec(content);
  return match ? { label: match[0] } : null;
}

/**
 * Full scan of a message. Returns the strongest verdict or null.
 * @returns {null | { type:string, label:string, action:string, timeoutMinutes?:number, delete:boolean }}
 */
function scanMessage(message, settings) {
  const content = message.content || '';
  if (!content) return null;

  if (settings.antiScam && settings.antiScam.enabled) {
    const hit = scanScam(content, { scanLinks: settings.antiScam.scanLinks });
    if (hit) {
      return {
        type: 'scam',
        label: hit.label,
        action: settings.antiScam.action,
        timeoutMinutes: settings.antiSpam.timeoutMinutes,
        delete: settings.antiScam.deleteMessage !== false,
      };
    }
  }

  if (settings.automod && settings.automod.enabled) {
    const hit = scanWords(content, settings.automod.words);
    if (hit) {
      return {
        type: 'badword',
        label: `filtered word \`${hit.label}\``,
        action: settings.automod.action,
        timeoutMinutes: settings.automod.timeoutMinutes,
        delete: true,
      };
    }
  }

  return null;
}

module.exports = { scanScam, scanWords, scanMessage, buildWordRegex, normalize, SCAM_PATTERNS };
