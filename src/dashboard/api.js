'use strict';
const express = require('express');
const { PermissionFlagsBits } = require('discord.js');
const store = require('../database');
const logger = require('../logger');
const events = require('../security/events');
const { lockdown, unlock, isLocked } = require('../security/lockdown');
const { sameOrigin } = require('./auth');

const MODULE_FILES = {
  antiRaid: '../commands/security/antiraid',
  antiNuke: '../commands/security/antinuke',
  antiSpam: '../commands/security/antispam',
  antiScam: '../commands/security/antiscam',
  automod: '../commands/security/automod',
};

const MODULE_META = {
  guard: { label: 'Master guard', icon: '🛡️', description: 'Master switch. When off, no protection module runs (commands still work).' },
  antiRaid: { label: 'Anti-Raid', icon: '🚪', description: 'Stops join floods and throwaway accounts; can lock the server during a raid.' },
  antiNuke: { label: 'Anti-Nuke', icon: '💥', description: 'Watches audit logs for mass channel/role deletes, bans, webhooks and permission abuse.' },
  antiSpam: { label: 'Anti-Spam', icon: '💬', description: 'Rate limits floods, duplicate spam, mass mentions, emoji spam and invites.' },
  antiScam: { label: 'Anti-Scam', icon: '🎣', description: 'Deletes phishing / free-nitro scam links before members can click them.' },
  automod: { label: 'AutoMod', icon: '🤬', description: 'Word filter with a configurable action for each filtered word.' },
};

const MODULE_KEYS = Object.keys(MODULE_FILES);

/** Field definitions come straight from the chat-command modules (single source of truth). */
const SCHEMA = {};
for (const [key, file] of Object.entries(MODULE_FILES)) {
  const cmd = require(file);
  SCHEMA[key] = (cmd.fields || []).map((field) => ({
    key: field.key,
    label: field.label,
    type: field.type,
    choices: field.choices || null,
    min: typeof field.min === 'number' ? field.min : null,
    max: typeof field.max === 'number' ? field.max : null,
  }));
}

const SNOWFLAKE = /^\d{17,20}$/;

function sanitizeSettings(settings) {
  const copy = JSON.parse(JSON.stringify(settings));
  const words = copy.automod?.words || [];
  copy.automod = { ...copy.automod, words: undefined, wordCount: words.length };
  return copy;
}

function moduleList(settings) {
  return [
    { key: 'guard', label: MODULE_META.guard.label, icon: MODULE_META.guard.icon, enabled: Boolean(settings.guard) },
    ...MODULE_KEYS.map((key) => ({
      key,
      label: MODULE_META[key].label,
      icon: MODULE_META[key].icon,
      enabled: Boolean(settings[key]?.enabled),
    })),
  ];
}

function guildSummary(client, guild) {
  const settings = store.get(guild.id);
  const stats = events.stats(guild.id);
  return {
    id: guild.id,
    name: guild.name,
    icon: guild.iconURL({ size: 128, extension: 'png' }),
    memberCount: guild.memberCount,
    ownerId: guild.ownerId,
    guard: Boolean(settings.guard),
    prefix: settings.prefix,
    locked: isLocked(guild.id),
    channels: settings.channels,
    modules: moduleList(settings),
    stats,
  };
}

function resolveWhitelist(client, guild, settings) {
  const users = settings.whitelist.users.map((id) => {
    const member = guild.members.cache.get(id);
    const user = member?.user || client.users.cache.get(id);
    return { id, name: user ? user.tag : null };
  });
  const roles = settings.whitelist.roles.map((id) => {
    const role = guild.roles.cache.get(id);
    return { id, name: role ? role.name : null, color: role ? role.hexColor : null };
  });
  return { users, roles };
}

function guildDetail(client, guild) {
  const settings = store.get(guild.id);
  const me = guild.members.me;
  const channels = [...guild.channels.cache.values()]
    .filter((channel) => channel.isTextBased() && !channel.isThread() && !channel.isVoiceBased())
    .sort((a, b) => (a.rawPosition || 0) - (b.rawPosition || 0))
    .map((channel) => ({ id: channel.id, name: channel.name, category: channel.parent?.name || null }));

  const roles = [...guild.roles.cache.values()]
    .filter((role) => role.id !== guild.id)
    .sort((a, b) => b.position - a.position)
    .map((role) => ({ id: role.id, name: role.name, color: role.hexColor, managed: role.managed }));

  return {
    guild: {
      ...guildSummary(client, guild),
      description: guild.description || null,
      createdAt: guild.createdTimestamp,
      botJoinedAt: guild.joinedTimestamp,
      checks: {
        administrator: Boolean(me?.permissions.has(PermissionFlagsBits.Administrator)),
        topRole: Boolean(me && guild.roles.highest && me.roles.highest.id === guild.roles.highest.id),
        rolePosition: me?.roles.highest.position ?? 0,
        roleCount: guild.roles.cache.size,
        roleTooLow: Boolean(me && me.roles.highest.position <= 1 && guild.roles.cache.size > 3),
        botRole: me ? me.roles.highest.name : null,
      },
    },
    settings: sanitizeSettings(settings),
    schema: SCHEMA,
    moduleMeta: MODULE_META,
    channels,
    roles,
    words: settings.automod.words.slice(0, 500),
    whitelist: resolveWhitelist(client, guild, settings),
  };
}

function logDashboardAction(client, guild, title, message) {
  events.add({
    type: 'system',
    severity: 'low',
    guildId: guild.id,
    guildName: guild.name,
    module: 'Dashboard',
    title: `Dashboard · ${title}`,
    message: String(message).slice(0, 300),
  });
}

function wrap(client, handler) {
  return (req, res) => {
    Promise.resolve()
      .then(() => handler(req, res))
      .catch((err) => {
        logger.error(`Dashboard API ${req.method} ${req.originalUrl}:`, err.message);
        if (!res.headersSent) res.status(500).json({ error: err.message || 'Internal error' });
      });
  };
}

function createRouter(client) {
  const router = express.Router();

  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
      return res.status(403).json({ error: 'Cross-origin request blocked' });
    }
    return next();
  });

  const findGuild = (req, res) => {
    const guild = client.guilds.cache.get(req.params.id);
    if (!guild) {
      res.status(404).json({ error: 'The bot is not in that server (or the cache is not ready yet).' });
      return null;
    }
    return guild;
  };

  // ── overview ─────────────────────────────────────────────────────────
  router.get(
    '/state',
    wrap(client, (_req, res) => {
      const guilds = [...client.guilds.cache.values()]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((guild) => guildSummary(client, guild));
      const totals = events.stats();
      const modulesOn = guilds.reduce((sum, guild) => sum + guild.modules.filter((m) => m.key !== 'guard' && m.enabled).length, 0);
      res.json({
        bot: {
          tag: client.user?.tag || 'SENTRIX',
          id: client.user?.id || null,
          avatar: client.user?.displayAvatarURL({ size: 128, extension: 'png' }) || null,
          ready: client.isReady(),
          ping: client.ws.ping,
          uptimeMs: client.uptime || 0,
          guildCount: client.guilds.cache.size,
          memberCount: client.guilds.cache.reduce((sum, guild) => sum + guild.memberCount, 0),
          commandCount: client.commands.size,
        },
        totals: { ...totals, modulesOn },
        guilds,
        recent: events.list({ limit: 25 }),
      });
    })
  );

  // ── one guild ────────────────────────────────────────────────────────
  router.get(
    '/guilds/:id',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      res.json(guildDetail(client, guild));
    })
  );

  router.post(
    '/guilds/:id/module',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const { module: key, enabled } = req.body || {};
      if (key !== 'guard' && !MODULE_KEYS.includes(key)) return res.status(400).json({ error: 'Unknown module' });
      const settings = store.get(guild.id);
      const value = Boolean(enabled);

      if (key === 'guard') settings.guard = value;
      else settings[key].enabled = value;
      store.save(guild.id);

      const label = MODULE_META[key].label;
      logDashboardAction(client, guild, `${label} ${value ? 'enabled' : 'disabled'}`, `Changed from the web dashboard by ${client.user?.tag || 'dashboard'}`);
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  router.post(
    '/guilds/:id/settings',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const { module: key, values } = req.body || {};
      if (!MODULE_KEYS.includes(key)) return res.status(400).json({ error: 'Unknown module' });
      if (!values || typeof values !== 'object') return res.status(400).json({ error: 'Missing values' });

      const settings = store.get(guild.id);
      const fields = SCHEMA[key];
      const updates = {};

      for (const [fieldKey, raw] of Object.entries(values)) {
        const field = fields.find((f) => f.key === fieldKey);
        if (!field) return res.status(400).json({ error: `Unknown setting: ${fieldKey}` });

        let parsed = raw;
        if (field.type === 'boolean') {
          if (typeof raw !== 'boolean') return res.status(400).json({ error: `${field.label} must be on/off` });
        } else if (field.type === 'integer') {
          parsed = Number(raw);
          if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
            return res.status(400).json({ error: `${field.label} must be a whole number` });
          }
          if (field.min !== null && parsed < field.min) return res.status(400).json({ error: `${field.label} minimum is ${field.min}` });
          if (field.max !== null && parsed > field.max) return res.status(400).json({ error: `${field.label} maximum is ${field.max}` });
        } else if (field.type === 'choice') {
          if (!field.choices.includes(raw)) {
            return res.status(400).json({ error: `${field.label} must be one of: ${field.choices.join(', ')}` });
          }
        } else {
          parsed = String(raw).slice(0, 200);
        }
        updates[fieldKey] = parsed;
      }

      Object.assign(settings[key], updates);
      store.save(guild.id);
      logDashboardAction(
        client,
        guild,
        `${MODULE_META[key].label} settings updated`,
        Object.entries(updates).map(([k, v]) => `${k}=${v}`).join(', ')
      );
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  router.post(
    '/guilds/:id/channels',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const settings = store.get(guild.id);
      const body = req.body || {};
      const next = { ...settings.channels };

      for (const key of ['log', 'alert']) {
        if (!(key in body)) continue;
        const value = body[key] ? String(body[key]) : null;
        if (!value) {
          next[key] = null;
          continue;
        }
        const channel = guild.channels.cache.get(value);
        if (!channel || !channel.isTextBased() || channel.isThread() || channel.isVoiceBased()) {
          return res.status(400).json({ error: `The selected ${key} channel is not a text channel in this server.` });
        }
        next[key] = channel.id;
      }

      settings.channels = next;
      store.save(guild.id);
      logDashboardAction(
        client,
        guild,
        'Channels updated',
        `log=${next.log ? `#${guild.channels.cache.get(next.log)?.name || next.log}` : 'off'}, alert=${
          next.alert ? `#${guild.channels.cache.get(next.alert)?.name || next.alert}` : 'off'
        }`
      );
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  router.post(
    '/guilds/:id/prefix',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const prefix = String(req.body?.prefix ?? '').trim();
      if (!prefix || prefix.length > 5 || /\s/.test(prefix)) {
        return res.status(400).json({ error: 'Prefix must be 1–5 characters with no spaces.' });
      }
      const settings = store.get(guild.id);
      settings.prefix = prefix;
      store.save(guild.id);
      logDashboardAction(client, guild, 'Prefix updated', `New prefix: ${prefix}`);
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  // ── whitelist ────────────────────────────────────────────────────────
  router.post(
    '/guilds/:id/whitelist',
    wrap(client, async (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const { action, type, id } = req.body || {};
      if (!['add', 'remove'].includes(action)) return res.status(400).json({ error: 'Action must be add or remove' });
      if (!['user', 'role'].includes(type)) return res.status(400).json({ error: 'Type must be user or role' });

      const targetId = String(id || '').replace(/[<@&!>]/g, '').trim();
      if (!SNOWFLAKE.test(targetId)) return res.status(400).json({ error: 'Paste a valid Discord user/role ID or mention.' });

      const settings = store.get(guild.id);
      const listKey = type === 'user' ? 'users' : 'roles';
      const list = settings.whitelist[listKey];
      let label = targetId;

      if (type === 'user') {
        const member = guild.members.cache.get(targetId) || (await guild.members.fetch(targetId).catch(() => null));
        const user = member?.user || (await client.users.fetch(targetId).catch(() => null));
        if (!user) return res.status(404).json({ error: 'No Discord user found with that ID.' });
        label = user.tag;
      } else {
        const role = guild.roles.cache.get(targetId) || (await guild.roles.fetch(targetId).catch(() => null));
        if (!role) return res.status(404).json({ error: 'No role found in this server with that ID.' });
        label = role.name;
      }

      if (action === 'add') {
        if (!list.includes(targetId)) list.push(targetId);
      } else {
        const index = list.indexOf(targetId);
        if (index === -1) return res.status(404).json({ error: `${label} is not on the whitelist.` });
        list.splice(index, 1);
      }
      store.save(guild.id);

      logDashboardAction(
        client,
        guild,
        action === 'add' ? `${type === 'user' ? 'User' : 'Role'} trusted` : `${type === 'user' ? 'User' : 'Role'} untrusted`,
        label
      );
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  // ── word filter ──────────────────────────────────────────────────────
  router.post(
    '/guilds/:id/words',
    wrap(client, (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const settings = store.get(guild.id);
      const { action, words } = req.body || {};

      const clean = (input) => {
        const parts = Array.isArray(input) ? input : String(input || '').split(/[\s,]+/);
        return [...new Set(parts.map((w) => String(w).trim().toLowerCase()).filter((w) => w && w.length <= 40))];
      };

      if (action === 'reset') {
        const defaults = require('../../config/default').defaults.automod.words;
        settings.automod.words = [...defaults];
      } else if (action === 'add') {
        const incoming = clean(words);
        if (!incoming.length) return res.status(400).json({ error: 'Enter at least one word.' });
        for (const word of incoming) if (!settings.automod.words.includes(word)) settings.automod.words.push(word);
      } else if (action === 'remove') {
        const incoming = clean(words);
        if (!incoming.length) return res.status(400).json({ error: 'Pick at least one word to remove.' });
        settings.automod.words = settings.automod.words.filter((word) => !incoming.includes(word));
      } else if (action === 'set') {
        const incoming = clean(words).slice(0, 500);
        settings.automod.words = incoming;
      } else {
        return res.status(400).json({ error: 'Unknown word action' });
      }

      store.save(guild.id);
      logDashboardAction(client, guild, 'Word filter updated', `${settings.automod.words.length} word(s) in the filter`);
      return res.json({ ok: true, detail: guildDetail(client, guild) });
    })
  );

  // ── lockdown ─────────────────────────────────────────────────────────
  router.post(
    '/guilds/:id/lockdown',
    wrap(client, async (req, res) => {
      const guild = findGuild(req, res);
      if (!guild) return;
      const action = String(req.body?.action || '').toLowerCase();
      const actor = `Dashboard (${client.user?.tag || 'web'})`;

      if (action === 'on') {
        const result = await lockdown(guild, `Manual lockdown from ${actor}`);
        return res.json({ ok: true, already: Boolean(result.already), channels: result.channels, detail: guildDetail(client, guild) });
      }
      if (action === 'off') {
        const result = await unlock(guild, `Lockdown lifted from ${actor}`);
        return res.json({ ok: true, wasLocked: Boolean(result.wasLocked), channels: result.channels, detail: guildDetail(client, guild) });
      }
      return res.status(400).json({ error: 'Use action "on" or "off".' });
    })
  );

  // ── activity feed ────────────────────────────────────────────────────
  router.get(
    '/events',
    wrap(client, (req, res) => {
      const guildId = SNOWFLAKE.test(String(req.query.guild || '')) ? String(req.query.guild) : null;
      const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300);
      const type = ['alert', 'punishment', 'log', 'system'].includes(req.query.type) ? req.query.type : null;
      res.json({
        events: events.list({ guildId, limit, type }),
        stats: events.stats(guildId),
      });
    })
  );

  return router;
}

module.exports = { createRouter, MODULE_META, MODULE_KEYS, SCHEMA };
