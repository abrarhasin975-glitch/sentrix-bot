'use strict';
const store = require('../database');
const { executeCommand } = require('../handlers/executor');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    if (!interaction.isChatInputCommand()) return;

    if (!interaction.inGuild()) {
      await interaction.reply({ content: 'This bot only works inside a server.', ephemeral: true }).catch(() => {});
      return;
    }

    const command = client.commands.get(interaction.commandName);
    if (!command) return;

    const args = [];
    const subcommand = interaction.options.getSubcommand(false);
    let declared;

    if (subcommand) {
      args.push(subcommand);
      const definition = (command.slash || []).find((entry) => entry.type === 'subcommand' && entry.name === subcommand);
      declared = (definition && definition.options) || [];
    } else {
      declared = command.slash || [];
    }

    for (const option of declared) {
      if (option.type === 'subcommand') continue;
      const value = interaction.options.get(option.name);
      if (value === null || value === undefined) continue;
      if (option.type === 'user' || option.type === 'channel' || option.type === 'role') args.push(value.id);
      else args.push(String(value));
    }

    await interaction.deferReply().catch(() => {});

    const ctx = {
      client,
      interaction,
      message: null,
      guild: interaction.guild,
      member: interaction.member,
      channel: interaction.channel,
      author: interaction.user,
      settings: store.get(interaction.guild.id),
      store,
      args,
      isSlash: true,
      reply: (payload) => {
        const data = typeof payload === 'string' ? { content: payload } : payload;
        if (interaction.deferred || interaction.replied) return interaction.editReply(data).catch(() => null);
        return interaction.reply(data).catch(() => null);
      },
    };

    await executeCommand(client, command, ctx);
  },
};
