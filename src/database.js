const fs = require('node:fs');
const path = require('node:path');
const logger = require('./logger');
const remote = require('./remoteStore');
const config = require('../config/default');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'guilds.json');

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Deep merge where `base` defines the shape. Arrays are replaced, not merged.
 */
function merge(base, patch) {
  if (Array.isArray(base)) return Array.isArray(patch) ? patch : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    for (const [key, value] of Object.entries(patch || {})) {
      out[key] = key in base ? merge(base[key], value) : value;
    }
    return out;
  }
  return patch === undefined ? base : patch;
}

class Store {
  constructor() {
    this.data = {};
    this.dirty = new Set();
    this.timer = null;
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      if (fs.existsSync(DB_FILE)) {
        const raw = JSON.parse(fs.readFileSync(DB_FILE, 'utf8') || '{}');
        for (const [guildId, value] of Object.entries(raw)) {
          this.data[guildId] = merge(clone(config.defaults), value);
        }
        logger.info(`Loaded settings for ${Object.keys(this.data).length} guild(s)`);
      }
    } catch (err) {
      logger.error('Failed to read database, starting with an empty one:', err.message);
      this.data = {};
    }
  }

  /** Returns the live settings object for a guild (safe to mutate, then call save). */
  get(guildId) {
    if (!this.data[guildId]) {
      this.data[guildId] = clone(config.defaults);
      this.markDirty(guildId);
    }
    return this.data[guildId];
  }

  has(guildId) {
    return Boolean(this.data[guildId]);
  }

  markDirty(guildId) {
    this.dirty.add(guildId);
    this.scheduleSave();
  }

  /** Mark a guild as changed and queue a debounced write. */
  save(guildId) {
    this.dirty.add(guildId);
    this.scheduleSave();
  }

  scheduleSave() {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 500);
    if (this.timer.unref) this.timer.unref();
  }

  flush() {
    if (!this.dirty.size) return;
    this.dirty.clear();
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const json = JSON.stringify(this.data, null, 2);
      const tmp = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmp, json);
      fs.renameSync(tmp, DB_FILE);
      remote.sync(json);
    } catch (err) {
      logger.error('Failed to write database:', err.message);
    }
  }

  remove(guildId) {
    if (this.data[guildId]) {
      delete this.data[guildId];
      this.save(guildId);
    }
  }
}

const store = new Store();

// Never lose data on shutdown
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    store.flush();
    process.exit(0);
  });
}
process.on('exit', () => store.flush());

module.exports = store;
