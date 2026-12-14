'use strict';
const fs = require('node:fs');
const path = require('node:path');
const logger = require('../logger');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
const FILE = path.join(DATA_DIR, 'events.json');
const MAX = 600;

/**
 * Small ring buffer of security events so the dashboard can show what the bot
 * did while nobody was looking at Discord. Persisted to data/events.json so a
 * restart does not wipe the history.
 */
class EventLog {
  constructor() {
    this.items = [];
    this.timer = null;
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(FILE)) return;
      const raw = JSON.parse(fs.readFileSync(FILE, 'utf8') || '[]');
      if (Array.isArray(raw)) this.items = raw.slice(-MAX);
    } catch (err) {
      logger.warn('Could not read the dashboard event log:', err.message);
    }
  }

  add(event) {
    const item = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      ts: Date.now(),
      ...event,
    };
    this.items.push(item);
    if (this.items.length > MAX) this.items.splice(0, this.items.length - MAX);
    this.scheduleSave();
    return item;
  }

  /** Newest first. */
  list({ guildId = null, limit = 100, type = null, severity = null } = {}) {
    let out = this.items;
    if (guildId) out = out.filter((item) => item.guildId === guildId);
    if (type) out = out.filter((item) => item.type === type);
    if (severity) out = out.filter((item) => item.severity === severity);
    return out.slice(-limit).reverse();
  }

  /** Counts for the last 24 hours. */
  stats(guildId = null) {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    const recent = this.items.filter((item) => item.ts >= since && (!guildId || item.guildId === guildId));
    return {
      total: recent.length,
      threats: recent.filter((item) => item.type === 'alert').length,
      punishments: recent.filter((item) => item.type === 'punishment').length,
      critical: recent.filter((item) => item.severity === 'critical').length,
    };
  }

  scheduleSave() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 1000);
    if (this.timer.unref) this.timer.unref();
  }

  flush() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = `${FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.items, null, 2));
      fs.renameSync(tmp, FILE);
    } catch (err) {
      logger.debug('Could not persist the dashboard event log:', err.message);
    }
  }
}

const events = new EventLog();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => events.flush());
}
process.on('exit', () => events.flush());

module.exports = events;
