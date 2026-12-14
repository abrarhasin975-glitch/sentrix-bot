'use strict';
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const logger = require('./logger');
const auth = require('./dashboard/auth');
const { createRouter } = require('./dashboard/api');

const APP_HTML = fs.readFileSync(path.join(__dirname, 'dashboard', 'public', 'app.html'), 'utf8');

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' https://cdn.discordapp.com data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
};

/**
 * One web server does everything:
 *   /health  – uptime ping target for free hosts (Render, Koyeb, UptimeRobot)
 *   /login   – password gate for the dashboard
 *   /        – the SENTRIX control dashboard (single-page app)
 *   /api/*   – JSON API used by the dashboard
 */
function startHealthServer(client) {
  const app = express();
  const startedAt = Date.now();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false, limit: '16kb' }));

  // keep the control panel out of search engines
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: client.isReady(),
      user: client.user ? client.user.tag : null,
      ping: client.ws.ping,
      guilds: client.guilds.cache.size,
      uptime: Math.floor((Date.now() - startedAt) / 1000),
    });
  });

  // ── dashboard auth ──────────────────────────────────────────────────
  app.get('/login', (req, res) => {
    if (!auth.isEnabled()) return res.status(503).type('html').send(auth.disabledPage());
    if (auth.isAuthed(req)) return res.redirect('/');
    res.set(SECURITY_HEADERS).type('html').send(auth.loginPage());
  });
  app.post('/login', auth.loginHandler);
  app.post('/logout', auth.logoutHandler);

  // ── JSON API ────────────────────────────────────────────────────────
  app.use('/api', auth.requireAuth, createRouter(client));

  // ── dashboard page ──────────────────────────────────────────────────
  app.get('/', auth.pageGuard, (_req, res) => {
    res.set(SECURITY_HEADERS).type('html').send(APP_HTML);
  });

  // temporary connectivity probe: does the host reach discord.com?
  app.get('/diag', async (_req, res) => {
    const out = { node: process.version, port: process.env.PORT, ready: client.isReady() };
    try {
      const started = Date.now();
      const r = await fetch('https://discord.com/api/v10/gateway', { signal: AbortSignal.timeout(12000) });
      out.gatewayApi = {
        status: r.status,
        ms: Date.now() - started,
        server: r.headers.get('server'),
        cfRay: r.headers.get('cf-ray'),
        retryAfter: r.headers.get('retry-after'),
        rateLimitGlobal: r.headers.get('x-ratelimit-global'),
        rateLimitRemaining: r.headers.get('x-ratelimit-remaining'),
        body: (await r.text()).slice(0, 200),
      };
    } catch (err) {
      out.gatewayApi = { error: `${err.name}: ${err.message}` };
    }
    try {
      const started = Date.now();
      const r = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` },
        signal: AbortSignal.timeout(12000),
      });
      out.authApi = {
        status: r.status,
        ms: Date.now() - started,
        retryAfter: r.headers.get('retry-after'),
        server: r.headers.get('server'),
        body: (await r.text()).slice(0, 200),
      };
    } catch (err) {
      out.authApi = { error: `${err.name}: ${err.message}` };
    }
    try {
      const dns = require('node:dns').promises;
      out.dns = await dns.lookup('discord.com');
    } catch (err) {
      out.dns = { error: err.message };
    }
    res.json(out);
  });

  app.use((req, res) => {
    if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
    return res.redirect('/');
  });

  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => {
    logger.info(`Health server listening on port ${port}`);
    auth.logStartupInfo();
  });

  server.on('error', (err) => {
    logger.warn(`Health server error: ${err.message} (the bot keeps running)`);
  });

  return server;
}

module.exports = { startHealthServer };
