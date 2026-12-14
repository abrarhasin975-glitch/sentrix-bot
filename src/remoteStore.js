'use strict';

/**
 * Optional durability layer for hosts with an ephemeral disk (Render free, etc).
 *
 * When GITHUB_TOKEN + GITHUB_REPO are configured, every settings flush is also
 * committed back to the repository, so a restart / redeploy boots with the
 * latest values instead of the values that were in the repo at build time.
 *
 * Disabled automatically when the variables are missing (local development).
 *
 * NOTE: keep the Render service on "autoDeploy = no" while this is enabled,
 * otherwise each settings commit would trigger a redeploy loop.
 */

const logger = require('./logger');

const token = (process.env.GITHUB_TOKEN || '').trim();
const repo = (process.env.GITHUB_REPO || '').trim(); // "owner/name"
const branch = (process.env.GITHUB_BRANCH || 'main').trim();
const filePath = (process.env.GITHUB_DATA_PATH || 'data/guilds.json').trim();

const enabled = Boolean(token && repo);

const API = `https://api.github.com/repos/${repo}/contents/${encodeURI(filePath)}`;

let inflight = false;
let pending = null;
let timer = null;
let lastSynced = null;

function headers() {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sentrix-bot',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

async function readCurrent() {
  const res = await fetch(`${API}?ref=${encodeURIComponent(branch)}`, { headers: headers() });
  if (res.status === 404) return { sha: null, text: null };
  if (!res.ok) throw new Error(`GET ${res.status}`);
  const body = await res.json();
  const text = body.content ? Buffer.from(body.content, 'base64').toString('utf8') : null;
  return { sha: body.sha, text };
}

async function write(sha, text) {
  const payload = {
    message: 'chore: sync settings from bot',
    content: Buffer.from(text, 'utf8').toString('base64'),
    branch,
  };
  if (sha) payload.sha = sha;

  const res = await fetch(API, {
    method: 'PUT',
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`PUT ${res.status} ${detail.slice(0, 160)}`);
  }
}

async function run(text) {
  if (!enabled) return;
  if (text === lastSynced) return;
  if (inflight) {
    pending = text;
    return;
  }
  inflight = true;
  try {
    const current = await readCurrent();
    if (current.text === text) {
      lastSynced = text;
      return;
    }
    await write(current.sha, text);
    lastSynced = text;
    logger.info('Settings synced to GitHub');
  } catch (err) {
    logger.warn('Settings sync failed:', err.message);
  } finally {
    inflight = false;
    const next = pending;
    pending = null;
    if (next && next !== lastSynced) {
      timer = setTimeout(() => {
        timer = null;
        run(next);
      }, 2000);
      if (timer.unref) timer.unref();
    }
  }
}

/** Queue a debounced remote copy of the given settings JSON. */
function sync(text) {
  if (!enabled) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    run(text);
  }, 3000);
  if (timer.unref) timer.unref();
}

module.exports = { sync, enabled };
