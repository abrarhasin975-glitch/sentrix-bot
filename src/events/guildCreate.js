'use strict';
const { EmbedBuilder } = require('discord.js');
const store = require('../database');
const logger = require('../logger');
const { deployToGuild } = require('../deploy');
const { colors, FOOTER } = require('../utils/embeds');

module.exports = {
  name: 'guildCreate',
  async execute(guild, client) {
    store.get(guild.id);
    logger.ready(`Joined new server: ${guild.name} (${guild.id}) · ${guild.memberCount} members`);

    // discord.js re-emits guildCreate for every guild on startup – only act
    // (register commands + welcome DM) when the bot actually just joined.
    const joinedAgo = guild.joinedTimestamp ? Date.now() - guild.joinedTimestamp : 0;
    if (joinedAgo > 120_000) return;

    // make /help and the rest available in this server right away
    try {
      const count = await deployToGuild(client, guild.id);
      logger.info(`Registered ${count} slash command(s) in new server ${guild.name} (${guild.id})`);
    } catch (err) {
      logger.warn(`Could not register commands in ${guild.name}: ${err.message}`);
    }

    const embed = new EmbedBuilder()
      .setColor(colors.brand)
      .setAuthor({ name: 'SENTRIX · Security' })
      .setTitle('🛡️ SENTRIX is now protecting your server')
      .setThumbnail(client.user?.displayAvatarURL?.({ size: 128, extension: 'png' }) || null)
      .setDescription(
        [
          'Thanks for adding me! A few quick steps and every protection module is live:',
          '',
          '**1. Give me the right permissions**',
          '> Administrator is required for anti-nuke, punishment and permission rollback.',
          '',
          '**2. Set a log + alert channel**',
          '> `/config log` → pick `#mod-logs`',
          '> `/config alert` → pick `#security-alerts`',
          '',
          '**3. Whitelist your trusted staff**',
          '> `/whitelist add` → pick your admin or staff role',
          '> Whitelisted people are never auto-punished.',
          '',
          '**4. Check everything**',
          '> `/security` — live overview',
          '> `/help` — every command',
          '',
          'Just type `/` in any channel — every command is listed, nothing to memorise.',
          '',
          '⚠️ Make sure my role is **above** the roles you want me to moderate, and that the server owner is not the only admin.',
        ].join('\n')
      )
      .setFooter({ text: FOOTER })
      .setTimestamp();

    try {
      const owner = await guild.fetchOwner();
      await owner.send({ embeds: [embed] });
    } catch {
      logger.debug(`Could not DM the owner of ${guild.name}`);
    }
  },
};
