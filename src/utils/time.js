const UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/** "10m" -> 600000. Returns null when the input is not a duration. */
function parseDuration(input) {
  const match = /^(\d+)\s*(s|sec|m|min|h|hr|d|day|w|week)s?$/i.exec(String(input || '').trim());
  if (!match) return null;
  const unit = match[2].toLowerCase();
  const key = unit.startsWith('s') ? 's' : unit.startsWith('m') ? 'm' : unit.startsWith('h') ? 'h' : unit.startsWith('d') ? 'd' : 'w';
  return Number(match[1]) * UNITS[key];
}

function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const parts = [];
  let left = ms;
  for (const [label, size] of [['d', UNITS.d], ['h', UNITS.h], ['m', UNITS.m], ['s', UNITS.s]]) {
    const value = Math.floor(left / size);
    if (value) {
      parts.push(`${value}${label}`);
      left -= value * size;
    }
  }
  return parts.slice(0, 2).join(' ') || '0s';
}

/** 1700000000000 -> "12m ago" */
function timeAgo(timestamp) {
  const diff = Date.now() - timestamp;
  if (diff < 1000) return 'just now';
  return `${formatDuration(diff)} ago`;
}

/** <t:...:R> discord timestamp */
function discordRelative(timestamp) {
  return `<t:${Math.floor(timestamp / 1000)}:R>`;
}

function ageInDays(timestamp) {
  return (Date.now() - timestamp) / UNITS.d;
}

module.exports = { parseDuration, formatDuration, timeAgo, discordRelative, ageInDays, UNITS };
