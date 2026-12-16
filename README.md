# 🛡️ Sentinel Guard

An all-in-one **Discord security bot**: anti-raid, anti-nuke, anti-spam,
anti-scam, automated moderation, permission monitoring, real-time alerts and
detailed audit logs — in one bot, with no database server and no paid services.

Built with `discord.js v14`. Runs on any free host that supports Node.js.

---

## ⚡ দ্রুত শুরু (Quick start in Bangla)

```bash
# 1) এই ফোল্ডারে টার্মিনাল খুলে:
npm install

# 2) .env ফাইলে তোমার bot token বসাও (DISCORD_TOKEN=...)

# 3) চালাও:
npm start
```

তারপর Discord-এ সার্ভারে গিয়ে:

```
/help                          ← সব command দেখাবে
/config log #mod-logs
/config alert #security-alerts
/whitelist add @তোমার-admin
/security
```

শুধু `/` লিখলেই Discord নিজে সব command + subcommand দেখিয়ে দেয় — কিছু মুখস্থ করতে হবে না।

**অথবা browser দিয়ে:** `http://localhost:3000` খোলো (hosting-এ app URL), `DASHBOARD_PASSWORD` দিয়ে login করো — module on/off, threshold, whitelist, log channel, lockdown সব click-এ।

---

## ✨ What you get

| Feature | Module | What it actually does |
| --- | --- | --- |
| 🛡️ Anti-Raid & Anti-Nuke | `antiRaid`, `antiNuke` | Detects join floods and mass deletions, bans/kicks/webhooks/bot-adds; punishes the actor, optionally locks the server |
| 🔒 Anti-Spam & Anti-Scam | `antiSpam`, `antiScam` | Flood, duplicate spam, mass mentions, emoji spam, invites, phishing links, fake "free Nitro" and crypto scams |
| 🤖 Automated Moderation | `automod` | Per-server filtered word list with delete / timeout / kick / ban |
| 👮 Advanced Permission Monitoring | `permissionMonitor` | Alerts (and rolls back) Administrator / Manage-* grants made by non-whitelisted users |
| 🚨 Real-Time Security Alerts | `alerts` | Instant embeds in your alert channel the moment a threat fires |
| 📋 Detailed Audit Logs | `auditLogEntryCreate` | Channel, role, member, webhook, emoji, invite, ban/kick and message events |
| ⚡ Automated Threat Detection | all | Runs with zero configuration — every module is on by default |
| 🔐 Server Protection & Access Control | `whitelist`, `lockdown`, `guard` | Trusted users/roles, instant server freeze, master kill switch |
| 🖥️ Web Dashboard | `dashboard` | Control every module, threshold, channel, whitelist and lockdown from a browser — no Discord commands needed |

---

## 📋 Requirements

- **Node.js 18 or newer** (tested on Node 20+)
- A Discord application → bot token
- The bot needs these **privileged intents** enabled in the Developer Portal:
  - ✅ `SERVER MEMBERS INTENT`
  - ✅ `MESSAGE CONTENT INTENT`

---

## 🚀 Setup (5 steps)

### 1. Create the application

1. Go to <https://discord.com/developers/applications> → **New Application**
2. **Bot** tab → **Reset Token** → copy the token (keep it secret, never commit it)
3. Copy the **Application ID** from **General Information**

### 2. Enable the intents

**Bot** tab → scroll to **Privileged Gateway Intents** → turn on:

- `SERVER MEMBERS INTENT`
- `MESSAGE CONTENT INTENT`
- (Presence is **not** needed)

### 3. Invite the bot

Replace `YOUR_CLIENT_ID` and open the link:

```
https://discord.com/api/oauth2/authorize?client_id=YOUR_CLIENT_ID&permissions=8&scope=bot%20applications.commands
```

> **Administrator is required.** Anti-nuke means the bot must be able to ban,
> delete roles, read the audit log and revert permission changes. You can use
> a custom permission set instead, but then some modules will be limited.

> **Invite fails / bot never joins?** The application must allow the `bot`
> scope. In the Developer Portal open **OAuth2 → Install Link** and tick
> **both** `bot` and `applications.commands`, keep **Public Bot** on, and make
> sure the account inviting has *Manage Server* in the target server. Without
> the `bot` scope Discord silently refuses the install.
>
> Slash commands are registered **globally** as well as per server, so a new
> server gets `/security` and friends even if it joined while the bot was
> restarting.

Then drag the bot's role **above** the roles you want it to moderate
(Server Settings → Roles).

### 4. Configure `.env`

```env
DISCORD_TOKEN=your_bot_token_here
CLIENT_ID=your_application_id
OWNER_IDS=your_own_user_id          # optional but recommended
DEFAULT_PREFIX=!
GUILD_ID=                           # optional – see below
AUTO_DEPLOY=true
PORT=3000
```

`OWNER_IDS` = your personal Discord user ID. Developers bypass every check and
can never be auto-punished.

`GUILD_ID` is **optional**. The bot registers its slash commands in *every*
server it is in (and instantly in any new server it joins), so you never have
to add another ID when the bot grows. Setting `GUILD_ID` just makes sure that
one server is included even before the bot's cache is ready.

### 5. Run

```bash
npm install
npm start
```

You should see:

```
[INFO ] Loaded 18 command(s)
[INFO ] Loaded 16 gateway event(s)
[INFO ] Health server listening on port 3000
[READY] Logged in as YourBot#1234 · 1 server(s)
```

Slash commands register automatically on startup (`AUTO_DEPLOY=true`).
To push them manually: `npm run deploy`.

---

## 🎛️ First 3 minutes in your server

```bash
# in your server
/security                     # check every module + your bot's permissions
/config log channel:#mod-logs         # detailed audit log
/config alert channel:#security-alerts # real-time threat alerts
/whitelist add user:@YourAdmin        # trusted people can do everything
/whitelist add role:@StaffRole        # roles work too
/whitelist add ids:111111111111111111,222222222222222222   # many at once
/whitelist list               # shows IDs + Discord tags
/antinuke status              # tune thresholds
/antiraid status

# prefix / mention equivalents still work
!security  ·  @SENTRIX security
```

> ⚠️ **Whitelist your staff before you tune anything.** The anti-nuke module
> bans whoever crosses the destructive-action threshold, and it cannot know
> that a deletion was legitimate unless that person is whitelisted.
>
> **Strict role guard:** whitelisted members (plus the server owner and the bot
> developer) can create, edit, move, assign and delete roles freely. Anybody
> else — **even an Administrator** — is **kicked immediately** the moment they
> give, take, create, edit, move or delete a role, and the change is rolled
> back where Discord allows it. The punishment can be switched to *strip* (all
> roles removed) in dashboard → Anti-Nuke → *Role changes: punishment*.
>
> **The SENTRIX role must be above the roles of the people it should kick.**
> Server Settings → Roles → drag the SENTRIX role to the top. If their highest
> role is equal to or above SENTRIX, Discord blocks the kick and the dashboard
> Activity feed shows “action blocked”. You cannot test this with the owner's
> or the bot developer's account — both are always exempt.
>
> Security commands (`/whitelist`, `/antinuke`, `/config`, …) are whitelist-only
> too: Administrator permission alone does not unlock them.

---

## 🖥️ Web dashboard

The same process that keeps free hosts alive also serves a full control panel.
Open your app URL in a browser (locally: <http://localhost:3000>) and log in
with the dashboard password.

**Live dashboard:** <https://sentrix-bot.onrender.com> (Render free, Frankfurt).
The service runs the bot and the dashboard in one process, so it stays online
even when the PC is off. `.github/workflows/keepalive.yml` pings `/health`
every 3 minutes so Render's free tier never spins the service down; each run
queues the next one itself, so it does not depend on GitHub's cron scheduler.

Settings changed in the dashboard are committed back to `data/guilds.json` in
the repository (`src/remoteStore.js`), so restarts and redeploys keep them.
Because of that the Render service runs with **autoDeploy = no** — after
pushing code, use *Render → Manual Deploy → Deploy latest commit*.
A backup copy of the source, `.env` and these notes lives in
`Desktop\SENTRIX-Secure` (ACL limited to the Windows user).

```env
DASHBOARD_ENABLED=true
DASHBOARD_PASSWORD=change-me
```

If `DASHBOARD_PASSWORD` is empty the bot generates one and prints it in the
console on first start (`Dashboard password: …`), then remembers it in
`data/dashboard.json`.

**What you can do without typing a single command**

| Tab | What it controls |
| --- | --- |
| **Overview** | Members, threats/punishments in the last 24h, active modules, log + alert channels, master guard, prefix, lockdown button, bot permission health, invite link |
| **Protection modules** | On/off switch for anti-raid, anti-nuke, anti-spam, anti-scam and automod, plus every threshold, action and toggle those modules have |
| **Whitelist** | Add many trusted users at once (comma/space separated IDs, with a member picker) and trusted roles. Each entry shows the Discord username, avatar, and a badge if the user left the server |
| **Activity** | Live feed of alerts, punishments and dashboard changes, filterable and auto-refreshing every 25 s |

Moderation commands (`/ban`, `/clear`, …) stay in Discord — the dashboard covers
the security configuration and monitoring.

**Security**

- Password login with an HMAC-signed, `HttpOnly`, `SameSite=Lax` cookie (7 days)
- 8 failed attempts per IP per 10 minutes, then a 10-minute lockout
- Cross-origin POSTs are rejected, plus CSP / `X-Frame-Options` headers
- `/health` stays public for uptime pingers; `/api/*` always requires a session

> Change `DASHBOARD_PASSWORD` after deploying, and use the host's HTTPS URL.
> Whoever has that password can lock your server and change every security
> setting.

### 🌍 Permanent link (always the same URL)

A permanent address needs a host that gives the bot a **public HTTPS port**.
Discloud only runs the bot process, so its URL is not reachable — use one of these:

| Option | Link you get | Always awake? | Cost |
| --- | --- | --- | --- |
| **Render** + UptimeRobot | `https://sentinel-guard.onrender.com` | Yes, with a 5-min ping | Free |
| **Oracle Cloud** Always Free VM | `http://<public-ip>` or your own domain | Yes | Free |
| Custom domain | `https://sentrix.yourdomain.com` | Depends on host | ~$1–10/year |

**Render (free, no card — what this project uses)**

1. Push the project to a GitHub repo (public is fine: `.env` is gitignored and
   secrets only live in Render's environment variables).
2. Render → **New → Web Service** → pick the repo → plan **Free**, region
   **Frankfurt**, build `npm install`, start `node index.js`, health check
   `/health`.
3. Add `DISCORD_TOKEN`, `CLIENT_ID`, `OWNER_IDS`, `GUILD_ID`,
   `DASHBOARD_PASSWORD`, `NODE_VERSION=20`.
4. Free instances sleep after ~15 min without traffic. Copy
   `.github/workflows/keepalive.yml` (or enable the Actions workflow already in
   the repo) — it pings `/health` every 5 minutes and keeps the bot awake 24/7
   without any extra account.

> Pick **Frankfurt** or **Oregon**: Discord rate-limits/blocks Render's
> Singapore IPs, and the bot then fails to log in.

**Custom name (e.g. `sentrix.yourdomain.com`)**

Buy any cheap domain → Render → **Settings → Custom Domains** → add the
subdomain → at your domain registrar create a `CNAME` pointing to
`your-app.onrender.com`. HTTPS is issued automatically.

> **Search engines:** the dashboard deliberately sends `noindex` and
> `robots.txt: Disallow: /`, because a login page in Google results only
> invites password guessing. Bookmark the link (or add it to your phone home
> screen) — that is your "always there" shortcut. If you *want* a public
> landing page for the bot, that should be a separate static page, not the
> control panel.

> **Free hosts and settings:** Render's free disk is ephemeral, so
> `data/guilds.json` resets on every redeploy. Your security settings survive
> normal restarts and sleep cycles; to keep them across deploys, mount a disk
> (paid) or point `DATA_DIR` at persistent storage.

---

## 🕹️ Commands

> **Slash first.** Everything is a slash command: type `/` in the chat box and
> Discord lists all of them. Each security command is split into subcommands,
> so `/antinuke` shows `on`, `off`, `status`, `threshold`, `window`, `action`,
> `punish-bots`… as buttons — nothing to memorise, nothing to type.
>
> Prefix (`!help`) and mention (`@SENTRIX help`) still work for power users.

### Security

| Command | Description |
| --- | --- |
| `security` | Full dashboard: modules, thresholds, live raid/lockdown state, bot permissions |
| `guard on\|off\|status` | Master switch for every protection module |
| `antinuke on\|off\|status` + settings | Anti-nuke configuration |
| `antiraid on\|off\|status` + settings | Anti-raid configuration |
| `antispam on\|off\|status` + settings | Anti-spam configuration |
| `antiscam on\|off\|status` + settings | Anti-scam configuration |
| `automod on\|off\|status` + `word add/remove/list/reset` | Filtered words |
| `whitelist add\|remove\|list [@user\|@role]` | Trusted users and roles |
| `lockdown on\|off\|status` | Freeze / restore every text channel |
| `config log\|alert\|show [#channel]` | Log + alert channels |
| `prefix <new>` | Change the command prefix |

Every module command follows the same shape:

```bash
!antinuke threshold 5        # 5 weighted points before punishment
!antinuke window 15          # inside 15 seconds
!antinuke action ban         # ban | kick | timeout | strip | none
!antinuke punishBots off
!antinuke protectPermissions on
```

### Moderation

| Command | Description |
| --- | --- |
| `ban <user> [reason]` | Ban with audit-log reason |
| `kick <user> [reason]` | Kick |
| `timeout <user> <10m\|2h\|7d> [reason]` | Timeout (max 28 days) |
| `clear <1-100>` | Bulk delete |
| `slowmode <seconds\|off> [#channel]` | Channel slowmode |

### General

`help`, `ping`

Everything also exists as a slash command (`/antinuke`, `/security`, …).

---

## 🧠 How the protection works

### Anti-Nuke (audit-log based)

Every destructive audit-log entry is weighted:

| Action | Points |
| --- | --- |
| Channel delete · Role delete · Ban · Kick | 2 |
| Prune members · Bot added | 3 |
| Webhook / emoji / sticker / thread delete, server rename | 1 |
| Permission abuse (via monitor) | 3 |

Cross the **threshold** (default 5) inside the **window** (default 15 s) and the
actor is **banned** (configurable). Whitelisted users, the owner, and the bot
itself are exempt. The bot's own actions are logged but never counted.

### Anti-Raid

- Join flood → `8` joins inside `15 s` triggers **raid mode** for `2 minutes`
- In raid mode every new join is kicked/banned, and (optionally) the server is
  locked down automatically
- Optional account-age gate (`antiraid kickYoungAccounts on`) blocks brand-new
  accounts — **off by default** so normal new users are not surprised

### Anti-Spam

Per user, per window: message flood, duplicated messages, mass mentions,
emoji spam, invite links, shouty caps. Default action is a 10-minute timeout.
Staff and whitelisted members are exempt.

### Anti-Scam

~16 regex families + a phishing-domain list, with leetspeak de-obfuscation
(`fr33 n1tr0`, `d1sc0rd-g1ft`, …). Matches are deleted instantly and the author
is banned by default.

### Permission Monitoring

`roleCreate`, `roleUpdate` and `guildMemberUpdate` are compared against the
audit log. If a **non-whitelisted** user hands out Administrator / Manage-* to
someone, the bot:

1. sends a high-severity alert,
2. reverts the role/permission,
3. adds points to the anti-nuke counter (optional auto-punish with
   `antinuke punishPermissionAbuse on`).

### Audit Logs

Set `config log #channel` and you get: channel/role create-update-delete,
member joins/leaves, nickname and role changes, bans/kicks, message
delete/edit, webhooks, invites, emojis and server changes.

---

## ☁️ Free hosting (2026)

The bot already includes a tiny web server (`/` and `/health`) so it works on
any host that expects an HTTP port.

### Option A — Discloud (easiest 24/7, free)

1. Sign up at <https://discloud.app>
2. Zip this folder **without** `node_modules` and `.env` (Discloud installs
   dependencies itself). Keep `discloud.config`.
3. Upload the zip → it runs 24/7 on their free tier.

### Option B — Render (free tier + uptime ping)

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → pick the repo (`render.yaml` is included).
3. Paste `DISCORD_TOKEN` / `CLIENT_ID` / `OWNER_IDS` when asked.
4. Render free services **sleep after ~15 min without HTTP traffic**. Create a
   free monitor at <https://uptimerobot.com> hitting
   `https://your-app.onrender.com/health` every 5 minutes.
5. Make sure the bot role is set up after the first boot.

### Option C — Koyeb (free nano instance)

1. Koyeb → **Create Service → GitHub** → Dockerfile build (included).
2. Port `3000`, health check path `/health`.
3. Add the same environment variables.
4. Free instances can scale to zero — keep the `/health` endpoint pinged.

### Option D — Oracle Cloud "Always Free" VM (most reliable)

A free ARM VM (4 CPU / 24 GB RAM) that truly runs 24/7:

```bash
# on the VM
sudo apt update && sudo apt install -y nodejs npm git
git clone <your-repo> && cd Bot
npm install
cp .env.example .env && nano .env      # paste token
npm install -g pm2
pm2 start index.js --name sentinel
pm2 save && pm2 startup
```

Requires a credit card for verification (not charged on Always Free).

### Not free anymore

Heroku free dynos, Railway's old free plan and Replit's always-on are gone —
don't waste time there.

### ⚠️ Free hosts and data persistence

Guild settings live in `data/guilds.json`. On hosts with an **ephemeral
filesystem** (Render free, Koyeb free, Discloud), that file resets on every
redeploy/restart. Two options:

- point `DATA_DIR` at a mounted persistent disk (Render disks, VPS, Oracle VM),
- or just re-run the 4 setup commands after a redeploy.

Your server's protection itself keeps working — only the per-server
configuration resets.

---

## 🗂️ Project structure

```
index.js                  client bootstrap, intents, health server
deploy-commands.js        manual slash command push
config/default.js         per-guild default settings
config/badwords.txt       seed word list
src/database.js           JSON store (debounced atomic writes)
src/web.js                health check + dashboard server
src/dashboard/
  auth.js                 password login, signed session cookie, rate limit
  api.js                  REST API for the dashboard
  public/app.html         single-page dashboard UI
src/handlers/             command loader, event loader, executor
src/events/               gateway events (16)
src/security/
  antiNuke.js             destructive action counter (audit log)
  antiRaid.js             join flood + account age
  antiSpam.js             per-user heuristics
  contentFilter.js        scam/phishing + word filter
  permissionMonitor.js    Administrator grant detection & rollback
  actions.js              safe punishment executor
  alerts.js               alert + audit log delivery
  events.js               dashboard activity feed (persisted ring buffer)
  lockdown.js             channel freeze/restore with snapshot
  buckets.js              weighted counters
src/commands/             security, moderation, general
tools/selfcheck.js        offline test suite
```

### Useful scripts

```bash
npm start      # run the bot
npm run dev    # run with auto restart
npm run deploy # push slash commands manually
npm run check  # offline self test (no Discord needed)
```

---

## 🩺 Troubleshooting

| Problem | Fix |
| --- | --- |
| `Used disallowed intents` | Enable **Server Members** + **Message Content** in the Developer Portal |
| `An invalid token was provided` | Re-copy the token from the Bot tab, no quotes/spaces in `.env` |
| Slash commands missing | Restart the bot (it re-registers in every server); in Discord press `Ctrl+R` |
| Bot never punishes | It needs **View Audit Log** + **Administrator**, and its role must be above the target |
| Bot cannot kick/ban | Role hierarchy — move the bot role higher |
| Settings reset after redeploy | Ephemeral filesystem — see "Free hosts and data persistence" |
| Too many alerts | `antinuke alertOnEveryAction off`, `antiraid alertOnJoin off` |

---

## 🔐 Security notes

- Never commit `.env` or share the token. If leaked → **Reset Token** immediately.
- Keep `OWNER_IDS` set so you can always recover from a lockout.
- Test thresholds on a private server first. Defaults are deliberately gentle,
  but anti-nuke bans by design.
- The bot never logs message content anywhere except into your own audit-log
  channel, and never sends it outside Discord.

## License

MIT
