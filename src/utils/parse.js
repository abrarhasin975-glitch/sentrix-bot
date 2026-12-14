'use strict';

const ID_RE = /^\d{15,25}$/;

function clean(input) {
  return String(input ?? '')
    .replace(/[<@!&#>]/g, '')
    .trim();
}

async function resolveMember(guild, input) {
  const id = clean(input);
  if (!id) return null;
  if (ID_RE.test(id)) {
    return guild.members.cache.get(id) || (await guild.members.fetch(id).catch(() => null));
  }
  const found = await guild.members.fetch({ query: id, limit: 1 }).catch(() => null);
  return found && found.size ? found.first() : null;
}

async function resolveRole(guild, input) {
  const id = clean(input);
  if (!id) return null;
  if (ID_RE.test(id)) {
    return guild.roles.cache.get(id) || (await guild.roles.fetch(id).catch(() => null));
  }
  const lower = id.toLowerCase();
  return guild.roles.cache.find((role) => role.name.toLowerCase() === lower || role.name.toLowerCase().includes(lower)) || null;
}

async function resolveChannel(guild, input) {
  const id = clean(input);
  if (!id) return null;
  if (ID_RE.test(id)) {
    return guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
  }
  const lower = id.toLowerCase().replace(/^#/, '');
  return guild.channels.cache.find((channel) => channel.name.toLowerCase() === lower) || null;
}

/** "10m" / "30" (minutes) -> milliseconds */
function parseDurationLoose(input, defaultUnitMs = 60_000) {
  const value = String(input || '').trim();
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value) * defaultUnitMs;
  const match = /^(\d+)\s*(s|sec|m|min|h|hr|d|day|w|week)s?$/i.exec(value);
  if (!match) return null;
  const unit = match[2].toLowerCase();
  const mult = unit.startsWith('s') ? 1000 : unit.startsWith('m') ? 60_000 : unit.startsWith('h') ? 3_600_000 : unit.startsWith('d') ? 86_400_000 : 604_800_000;
  return Number(match[1]) * mult;
}

module.exports = { resolveMember, resolveRole, resolveChannel, parseDurationLoose, clean, ID_RE };
