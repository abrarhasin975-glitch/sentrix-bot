'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const logger = require('../logger');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', '..', 'data');
const FILE = path.join(DATA_DIR, 'dashboard.json');
const COOKIE = 'sx_session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function loadState() {
  try {
    if (fs.existsSync(FILE)) {
      const parsed = JSON.parse(fs.readFileSync(FILE, 'utf8') || '{}');
      if (parsed && parsed.secret) return parsed;
    }
  } catch (err) {
    logger.warn('Could not read dashboard settings, creating new ones:', err.message);
  }
  return null;
}

function saveState() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
  } catch (err) {
    logger.warn('Could not save dashboard settings:', err.message);
  }
}

let state = loadState();
if (!state) {
  state = { secret: crypto.randomBytes(32).toString('hex'), password: crypto.randomBytes(9).toString('base64url') };
  saveState();
}

function isEnabled() {
  return String(process.env.DASHBOARD_ENABLED || 'true').toLowerCase() !== 'false';
}

function getPassword() {
  const fromEnv = (process.env.DASHBOARD_PASSWORD || '').trim();
  return fromEnv || state.password;
}

function passwordSource() {
  return (process.env.DASHBOARD_PASSWORD || '').trim() ? 'env' : 'generated';
}

function sign(exp) {
  return crypto.createHmac('sha256', state.secret).update(`session:${exp}`).digest('base64url');
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isAuthed(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return false;
  const [expRaw, sig] = token.split('.');
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Date.now() || !sig) return false;
  return safeEqual(sig, sign(expRaw));
}

function setSession(req, res) {
  const exp = Date.now() + SESSION_MS;
  const value = `${exp}.${sign(exp)}`;
  const cookie = `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_MS / 1000)}${
    req.secure ? '; Secure' : ''
  }`;
  res.setHeader('Set-Cookie', cookie);
}

function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// simple brute-force protection: 8 bad passwords per IP per 10 minutes
const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((ts) => now - ts < 10 * 60 * 1000);
  attempts.set(ip, list);
  if (attempts.size > 5000) attempts.clear();
  return list.length >= 8;
}
function recordFailure(ip) {
  const list = attempts.get(ip) || [];
  list.push(Date.now());
  attempts.set(ip, list);
}

/** Blocks browser requests coming from another site (CSRF guard). */
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function requireAuth(req, res, next) {
  if (!isEnabled()) return res.status(404).json({ error: 'Dashboard is disabled' });
  if (!isAuthed(req)) return res.status(401).json({ error: 'Not logged in' });
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) {
    return res.status(403).json({ error: 'Cross-origin request blocked' });
  }
  return next();
}

function pageGuard(req, res, next) {
  if (!isEnabled()) return res.status(503).send(disabledPage());
  if (!isAuthed(req)) return res.redirect('/login');
  return next();
}

function loginHandler(req, res) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (tooManyAttempts(ip)) {
    return res.status(429).type('html').send(loginPage('Too many attempts. Wait 10 minutes and try again.'));
  }

  const submitted = String(req.body?.password || '');
  if (!submitted || !safeEqual(submitted, getPassword())) {
    recordFailure(ip);
    logger.warn(`Dashboard: failed login from ${ip}`);
    return res.status(401).type('html').send(loginPage('Wrong password. Try again.'));
  }

  attempts.delete(ip);
  setSession(req, res);
  logger.info(`Dashboard: login from ${ip}`);
  return res.redirect('/');
}

function logoutHandler(_req, res) {
  clearSession(res);
  res.redirect('/login');
}

function loginPage(message = '') {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>SENTRIX · Sign in</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(1000px 600px at 50% -10%,#2b2f6b 0%,#111214 55%);color:#e6e8ec;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}
.card{width:min(400px,92vw);background:#1b1d22;border:1px solid #2b2e36;border-radius:18px;padding:34px 30px 28px;box-shadow:0 24px 60px #0009}
.logo{width:56px;height:56px;border-radius:16px;background:linear-gradient(135deg,#5865f2,#8b5cf6);display:grid;place-items:center;font-size:28px;margin-bottom:16px}
h1{margin:0 0 4px;font-size:21px;letter-spacing:.3px}
p.sub{margin:0 0 22px;color:#9aa1ad;font-size:14px}
label{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:#9aa1ad;margin-bottom:7px}
input[type=password]{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #343843;background:#111318;color:#fff;font-size:15px;outline:none}
input[type=password]:focus{border-color:#5865f2;box-shadow:0 0 0 3px #5865f233}
button{width:100%;margin-top:14px;padding:12px;border:0;border-radius:10px;background:#5865f2;color:#fff;font-size:15px;font-weight:600;cursor:pointer}
button:hover{background:#4752c4}
.err{margin:0 0 16px;padding:10px 12px;border-radius:9px;background:#ed424522;border:1px solid #ed424555;color:#ff9a9a;font-size:13px}
.foot{margin-top:18px;color:#6f7683;font-size:12px;text-align:center}
</style></head>
<body><form class="card" method="post" action="/login" autocomplete="off">
<div class="logo">🛡️</div>
<h1>SENTRIX Dashboard</h1>
<p class="sub">Enter the dashboard password from your <code>.env</code> file.</p>
${message ? `<div class="err">${message.replace(/[<>&]/g, '')}</div>` : ''}
<label for="password">Password</label>
<input id="password" name="password" type="password" required autofocus placeholder="••••••••••••">
<button type="submit">Sign in</button>
<div class="foot">Protected area · sessions expire after 7 days</div>
</form></body></html>`;
}

function disabledPage() {
  return `<!doctype html><html><head><meta charset="utf-8"><title>SENTRIX</title>
<style>body{background:#111214;color:#e6e8ec;font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0}
.card{background:#1b1d22;border:1px solid #2b2e36;border-radius:16px;padding:30px 36px;text-align:center}
a{color:#8ea1ff}</style></head><body><div class="card"><h2>🛡️ Dashboard is turned off</h2>
<p>Set <code>DASHBOARD_ENABLED=true</code> in your environment to use it.</p>
<p><a href="/health">Health check →</a></p></div></body></html>`;
}

/** Logs the dashboard URL + password hint once at startup. */
function logStartupInfo() {
  if (!isEnabled()) {
    logger.info('Dashboard disabled (DASHBOARD_ENABLED=false)');
    return;
  }
  const port = Number(process.env.PORT) || 3000;
  logger.info(`Dashboard ready on port ${port} (path /) · password from ${passwordSource()}`);
  if (passwordSource() === 'generated') {
    logger.warn(`DASHBOARD_PASSWORD is not set – generated dashboard password: ${state.password}`);
  }
}

module.exports = {
  isEnabled,
  getPassword,
  isAuthed,
  requireAuth,
  pageGuard,
  loginHandler,
  logoutHandler,
  loginPage,
  disabledPage,
  logStartupInfo,
  sameOrigin,
};
