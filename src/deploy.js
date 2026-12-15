'use strict';
const { REST, Routes, SlashCommandBuilder } = require('discord.js');
const logger = require('./logger');

const OPTION_BUILDER = {
  string: 'addStringOption',
  integer: 'addIntegerOption',
  boolean: 'addBooleanOption',
  user: 'addUserOption',
  channel: 'addChannelOption',
  role: 'addRoleOption',
  number: 'addNumberOption',
};

function addOption(parent, option) {
  const adder = OPTION_BUILDER[option.type];
  if (!adder) return;

  parent[adder]((opt) => {
    opt.setName(option.name).setDescription(String(option.description || option.name).slice(0, 100));
    if (option.required) opt.setRequired(true);
    if (option.choices) {
      opt.addChoices(...option.choices.map((choice) => ({ name: String(choice), value: String(choice) })));
    }
    if (option.type === 'integer' || option.type === 'number') {
      if (typeof option.min === 'number') opt.setMinValue(option.min);
      if (typeof option.max === 'number') opt.setMaxValue(option.max);
    }
    return opt;
  });
}

/**
 * Turns a command definition into slash-command JSON.
 * Supports both flat options and subcommands:
 *   slash: [{ type: 'subcommand', name: 'on', options: [...] }]
 */
function buildSlashData(command) {
  const builder = new SlashCommandBuilder()
    .setName(command.name)
    .setDescription(String(command.description || command.name).slice(0, 100));

  const slash = command.slash || [];
  const usesSubcommands = slash.some((entry) => entry.type === 'subcommand');

  if (usesSubcommands) {
    for (const sub of slash) {
      builder.addSubcommand((option) => {
        option.setName(sub.name).setDescription(String(sub.description || sub.name).slice(0, 100));
        for (const child of sub.options || []) addOption(option, child);
        return option;
      });
    }
  } else {
    for (const option of slash) addOption(builder, option);
  }

  // Admin commands stay visible to everybody: the real gate is in the command
  // executor, which allows Manage-Server holders *and* whitelisted members.
  // A default-permission filter would hide them from whitelisted non-admins.
  return builder.toJSON();
}

function buildBody(client) {
  return [...client.commands.values()].map(buildSlashData);
}

function restClient(client) {
  return new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN || '');
}

function applicationId(client) {
  const id = client.application?.id || client.user?.id || process.env.CLIENT_ID;
  if (!id) throw new Error('CLIENT_ID is missing – add it to your .env file');
  return id;
}

/** Register every command in one specific guild (instant, no 1-hour wait). */
async function deployToGuild(client, guildId) {
  const body = buildBody(client);
  await restClient(client).put(Routes.applicationGuildCommands(applicationId(client), guildId), { body });
  return body.length;
}

/**
 * Registers the commands everywhere the bot currently is.
 * Guild-scoped commands appear instantly, so a new server never has to wait
 * and no GUILD_ID needs to be added by hand.
 */
async function deploy(client) {
  const body = buildBody(client);
  const rest = restClient(client);
  const appId = applicationId(client);

  const guildIds = [...client.guilds.cache.keys()];
  const extraGuild = (process.env.GUILD_ID || '').trim();
  if (extraGuild && !guildIds.includes(extraGuild)) guildIds.push(extraGuild);

  // Always publish the commands globally as well: a server that joins while the
  // bot is restarting never misses them, because global commands work everywhere.
  try {
    await rest.put(Routes.applicationCommands(appId), { body });
    logger.info(`Registered ${body.length} slash command(s) globally`);
  } catch (err) {
    logger.warn(`Global slash command registration failed: ${err.message}`);
  }

  if (!guildIds.length) return;

  let done = 0;
  for (const guildId of guildIds) {
    try {
      await rest.put(Routes.applicationGuildCommands(appId, guildId), { body });
      done += 1;
    } catch (err) {
      logger.warn(`Could not register commands in guild ${guildId}: ${err.message}`);
    }
  }

  logger.info(`Registered ${body.length} slash command(s) in ${done}/${guildIds.length} server(s) (instant)`);
}

module.exports = { deploy, deployToGuild, buildSlashData };
