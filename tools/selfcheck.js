'use strict';
/**
 * Offline self check – run with `npm run check`.
 * Loads every command/event, builds the slash payloads, validates every
 * subcommand/option name and runs a few unit checks on the detection engines.
 * No Discord connection needed.
 */
process.env.DISCORD_TOKEN = process.env.DISCORD_TOKEN || 'offline-check';
// keep the self check away from the real data/ folder
process.env.DATA_DIR = process.env.DATA_DIR || require('node:path').join(require('node:os').tmpdir(), 'sentrix-selfcheck');

const { Collection } = require('discord.js');
const { loadCommands } = require('../src/handlers/commandHandler');
const { loadEvents } = require('../src/handlers/eventHandler');
const { buildSlashData } = require('../src/deploy');
const { scanScam, scanWords } = require('../src/security/contentFilter');
const antiSpam = require('../src/security/antiSpam');
const { parseDuration, formatDuration } = require('../src/utils/time');

(async () => {
let failures = 0;
function check(label, condition, extra = '') {
  if (condition) {
    console.log(`  ✓ ${label}`);
  } else {
    failures += 1;
    console.log(`  ✗ ${label} ${extra}`);
  }
}

const NAME_RE = /^[-_\p{L}\p{N}]{1,32}$/u;

function validateCommand(command) {
  const problems = [];
  const seen = new Set();

  for (const entry of command.slash || []) {
    if (!NAME_RE.test(entry.name)) problems.push(`bad name "${entry.name}"`);
    if (entry.name !== entry.name.toLowerCase()) problems.push(`name not lowercase "${entry.name}"`);
    if (String(entry.description || '').length > 100) problems.push(`long description on "${entry.name}"`);

    if (entry.type === 'subcommand') {
      if (seen.has(entry.name)) problems.push(`duplicate subcommand "${entry.name}"`);
      seen.add(entry.name);
    }

    for (const option of entry.options || []) {
      if (!NAME_RE.test(option.name)) problems.push(`bad option name "${option.name}"`);
      if (String(option.description || '').length > 100) problems.push(`long option description on "${option.name}"`);
    }
  }
  return problems;
}

console.log('\n[1] Commands');
const client = { commands: new Collection(), aliases: new Collection() };
loadCommands(client);

let broken = 0;
for (const command of client.commands.values()) {
  try {
    const data = buildSlashData(command);
    if (data.name !== command.name) throw new Error('name mismatch');
  } catch (err) {
    broken += 1;
    console.log(`  ✗ ${command.name}: ${err.message}`);
    continue;
  }

  const problems = validateCommand(command);
  if (problems.length) {
    broken += 1;
    console.log(`  ✗ ${command.name}: ${problems.join(', ')}`);
  }
}
check(`${client.commands.size} commands build valid slash payloads`, broken === 0, `${broken} broken`);

const sample = buildSlashData(client.commands.get('antinuke'));
const subNames = (sample.options || []).map((option) => option.name);
check('antinuke exposes subcommands', subNames.length > 3, subNames.join(','));
check('antinuke has on/off/status', ['on', 'off', 'status'].every((n) => subNames.includes(n)));
check('antinuke has kebab settings', subNames.includes('punish-bots') && subNames.includes('alert-on-every-action'));

console.log('\n[2] Events');
const eventNames = [];
const fake = { on: (name) => eventNames.push(name), once: (name) => eventNames.push(name) };
loadEvents(fake);
check('events registered', eventNames.length > 0);
check('auditLogEntryCreate present', eventNames.includes('auditLogEntryCreate'));
check('messageCreate present', eventNames.includes('messageCreate'));
check('ready event present', eventNames.includes('clientReady') || eventNames.includes('ready'));

console.log('\n[3] Security engines');
const scamSamples = [
  'free nitro here https://discordgift.site/claim',
  'Congratulations you won 3 months of discord nitro!',
  '@everyone claim your free steam gift',
  'double your btc today',
];
for (const sample of scamSamples) {
  check(`scam detected: "${sample.slice(0, 34)}…"`, Boolean(scanScam(sample)));
}

const cleanSamples = [
  'hello everyone, how are you?',
  'https://github.com/discordjs/discord.js',
  'I will be afk for 10 minutes',
  '@everyone free games tonight!',
];
for (const sample of cleanSamples) {
  check(`clean message allowed: "${sample.slice(0, 34)}"`, !scanScam(sample));
}

check('word filter matches', Boolean(scanWords('what the fuck is this', ['fuck'])));
check('word filter respects boundaries', !scanWords('scunthorpe', ['cunt']));

const { PermissionsBitField } = require('discord.js');
const { dangerousIn } = require('../src/security/permissionMonitor');
check('dangerousIn detects Administrator', dangerousIn(new PermissionsBitField(['Administrator'])).includes('Administrator'));
check('dangerousIn tolerates array input', dangerousIn([]).length === 0);

const settings = {
  antiSpam: {
    enabled: true,
    maxMessages: 3,
    window: 5,
    duplicateLimit: 3,
    maxMentions: 5,
    maxEmojis: 10,
    action: 'timeout',
    timeoutMinutes: 5,
    antiInvite: true,
    antiCaps: true,
  },
  antiScam: { enabled: false },
  automod: { enabled: false },
};

const guild = { id: '1' };
const author = { id: '2' };
const fakeMessage = (content, mentions = 0) => ({
  guild,
  author,
  content,
  mentions: { users: { size: mentions }, roles: { size: 0 } },
});

let verdict = null;
for (let i = 0; i < 5; i += 1) verdict = antiSpam.evaluate(fakeMessage('spam'), settings);
check('flood detected', Boolean(verdict), JSON.stringify(verdict));

antiSpam.clearUser('1', '2');
verdict = antiSpam.evaluate(fakeMessage('hello', 9), settings);
check('mass mention detected', verdict && verdict.type === 'mass-mention');

antiSpam.clearUser('1', '2');
verdict = antiSpam.evaluate(fakeMessage('join discord.gg/abcdef'), settings);
check('invite detected', verdict && verdict.type === 'invite');

// ── whitelist + strict role guard ─────────────────────────────────────
const { isWhitelisted, isStaff } = require('../src/utils/permissions');
const roleGuard = require('../src/security/roleGuard');
const { AuditLogEvent } = require('discord.js');

const wlGuild = {
  id: '3',
  name: 'Selfcheck',
  ownerId: '111111111111111111',
  client: { user: { id: '222222222222222222', tag: 'SENTRIX#0001' } },
  members: { cache: new Map(), fetch: async () => null, fetchMe: async () => null, me: null },
  roles: { cache: new Map(), fetch: async () => null },
  channels: { cache: new Map(), fetch: async () => null },
};
const wlSettings = {
  antiNuke: { enabled: true, roleGuard: true, punishBots: false },
  whitelist: { users: ['333333333333333333'], roles: [] },
};

check('server owner bypasses everything', isWhitelisted(wlGuild, wlSettings, { id: wlGuild.ownerId }));
check('bot itself bypasses everything', isWhitelisted(wlGuild, wlSettings, { id: wlGuild.client.user.id }));
check('whitelisted user is exempt', isWhitelisted(wlGuild, wlSettings, { id: '333333333333333333' }));
check('stranger is not exempt', !isWhitelisted(wlGuild, wlSettings, { id: '444444444444444444' }));
check(
  'whitelisted user counts as staff',
  isStaff({ id: '333333333333333333', guild: wlGuild, permissions: { has: () => false }, roles: null }, wlSettings)
);

const roleEntry = { action: AuditLogEvent.RoleCreate, executorId: '444444444444444444', targetId: '555555555555555555' };
const kicked = await roleGuard.handle(roleEntry, wlGuild, wlSettings, wlGuild.client);
check('stranger role change is punished', kicked === true);

const skipped = await roleGuard.handle(
  { ...roleEntry, executorId: '333333333333333333' },
  wlGuild,
  wlSettings,
  wlGuild.client
);
check('whitelisted role change is allowed', skipped === false);

const disabled = await roleGuard.handle(roleEntry, wlGuild, { ...wlSettings, antiNuke: { ...wlSettings.antiNuke, roleGuard: false } }, wlGuild.client);
check('role guard respects its toggle', disabled === false);

// the audit-log event must be registered under the name discord.js really emits
const registered = [];
loadEvents({ on: (name) => registered.push(name), once: (name) => registered.push(name) });
check('audit log event registered (guildAuditLogEntryCreate)', registered.includes('guildAuditLogEntryCreate'));
const aliases = new Set(['auditLogEntryCreate']); // v15 compatibility alias
check('every event name is a real gateway event', registered.every((name) => aliases.has(name) || Object.values(require('discord.js').Events).includes(name)));

console.log('\n[4] Utils');
check('parseDuration 10m', parseDuration('10m') === 600_000);
check('formatDuration 90061000', formatDuration(90_061_000) === '1d 1h');

console.log('\n[5] Dashboard');
const dashboard = require('../src/dashboard/api');
check('all 5 module schemas present', Object.keys(dashboard.SCHEMA).length === 5);
check('antiNuke schema has threshold', dashboard.SCHEMA.antiNuke.some((field) => field.key === 'threshold'));
check('antiSpam schema has action choices', Boolean(dashboard.SCHEMA.antiSpam.find((field) => field.key === 'action')?.choices?.length));
const auth = require('../src/dashboard/auth');
check('auth helpers exported', typeof auth.loginHandler === 'function' && typeof auth.requireAuth === 'function');
check('dashboard password available', auth.getPassword().length >= 6);

console.log('\n[6] Event log');
const eventLog = require('../src/security/events');
const beforeEvents = eventLog.list({ guildId: 'test-guild' }).length;
const beforeThreats = eventLog.stats('test-guild').threats;
eventLog.add({ type: 'alert', severity: 'high', guildId: 'test-guild', guildName: 'Test', title: 'Test · alert', message: 'hello' });
check('event recorded', eventLog.list({ guildId: 'test-guild' }).length === beforeEvents + 1);
check('event stats count threats', eventLog.stats('test-guild').threats === beforeThreats + 1);

console.log('\n[7] Deploy');
check('deploy() exported', typeof require('../src/deploy').deploy === 'function');
check('deployToGuild() exported', typeof require('../src/deploy').deployToGuild === 'function');

console.log(`\n${failures === 0 ? '✅ All checks passed' : `❌ ${failures} check(s) failed`}\n`);
process.exit(failures === 0 ? 0 : 1);
})();
