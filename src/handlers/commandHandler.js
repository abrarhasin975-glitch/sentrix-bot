'use strict';
const fs = require('node:fs');
const path = require('node:path');
const logger = require('../logger');

function loadCommands(client) {
  const dir = path.join(__dirname, '..', 'commands');
  if (!fs.existsSync(dir)) throw new Error(`Commands directory not found: ${dir}`);

  let count = 0;
  for (const category of fs.readdirSync(dir)) {
    const categoryDir = path.join(dir, category);
    if (!fs.statSync(categoryDir).isDirectory()) continue;

    for (const file of fs.readdirSync(categoryDir)) {
      if (!file.endsWith('.js') || file.startsWith('_')) continue;

      const command = require(path.join(categoryDir, file));
      if (!command.name || typeof command.execute !== 'function') {
        logger.warn(`Skipping invalid command file: ${category}/${file}`);
        continue;
      }

      command.category = command.category || category;
      command.usage = command.usage || command.name;
      client.commands.set(command.name, command);
      for (const alias of command.aliases || []) {
        if (client.commands.has(alias)) logger.warn(`Alias "${alias}" is already taken`);
        client.aliases.set(alias, command.name);
      }
      count += 1;
    }
  }

  logger.info(`Loaded ${count} command(s)`);
}

module.exports = { loadCommands };
