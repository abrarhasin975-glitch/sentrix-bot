'use strict';
const fs = require('node:fs');
const path = require('node:path');
const logger = require('../logger');

/**
 * discord.js renamed `ready` -> `clientReady` in 14.16 and drops the old name
 * in v15. Listening to both would print a deprecation warning, so detect the
 * installed version and register only what it supports.
 */
function discordJsMinor() {
  try {
    const entry = require.resolve('discord.js'); // .../discord.js/src/index.js
    const pkg = JSON.parse(fs.readFileSync(path.join(entry, '..', '..', 'package.json'), 'utf8'));
    return Number(pkg.version.split('.')[1]) || 99;
  } catch {
    return 99;
  }
}

function loadEvents(client) {
  const dir = path.join(__dirname, '..', 'events');
  if (!fs.existsSync(dir)) throw new Error(`Events directory not found: ${dir}`);

  const modernReady = discordJsMinor() >= 16;
  const files = fs.readdirSync(dir).filter((file) => file.endsWith('.js'));

  for (const file of files) {
    const event = require(path.join(dir, file));
    const name = event.name || path.basename(file, '.js');

    // `also` registers the same handler under extra event names
    let names = [name, ...(event.also || [])];
    if (name === 'clientReady' && modernReady) names = ['clientReady'];

    for (const eventName of names) {
      const handler = (...args) =>
        Promise.resolve()
          .then(() => event.execute(...args, client))
          .catch((err) => logger.error(`Event "${eventName}" crashed:`, err));

      if (event.once) client.once(eventName, handler);
      else client.on(eventName, handler);
    }
  }

  logger.info(`Loaded ${files.length} gateway event(s)`);
}

module.exports = { loadEvents };
