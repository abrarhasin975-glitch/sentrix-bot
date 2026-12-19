'use strict';
const store = require('../database');
const logger = require('../logger');
const { isWhitelisted, isStaff, isDeveloper } = require('../utils/permissions');
const { executeCommand } = require('../handlers/executor');
const { scanMessage } = require('../security/contentFilter');
const antiSpam = require('../security/antiSpam');
const { punish } = require('../security/actions');
const { securityAlert } = require('../security/alerts');
const { info, nameOf } = require('../utils/embeds');

function buildContext(client, message) {
  return {
    client,
    message,
    guild: message.guild,
    member: message.member,
    channel: message.channel,
    author: message.author,
    settings: store.get(message.guild.id),
    store,
    isSlash: false,
    reply: (payload) => {
      const data = typeof payload === 'string' ? { content: payload } : payload;
      return message.reply({ allowedMentions: { repliedUser: false }, ...data }).catch(() => null);
    },
  };
}

/** guild:user -> last time we acted, stops repeated punishments/alerts for one spammer */
const recentThreats = new Map();

async function handleThreat(message, verdict, module) {
  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();
  const repeat = now - (recentThreats.get(key) || 0) < 15_000;
  recentThreats.set(key, now);
  if (recentThreats.size > 5000) recentThreats.clear();

  if (verdict.delete) await message.delete().catch(() => {});

  // the user was already handled seconds ago – keep deleting, don't spam alerts
  if (repeat) return;

  if (verdict.action && verdict.action !== 'none') {
    await punish(message.guild, message.author.id, {
      action: verdict.action,
      module,
      severity: module === 'Anti-Scam' ? 'critical' : 'medium',
      reason: `${verdict.label} in #${message.channel.name}`,
      timeoutMinutes: verdict.timeoutMinutes,
      channelId: message.channel.id,
    });
    return;
  }

  if (verdict.silent) return;

  await securityAlert(message.guild, {
    severity: module === 'Anti-Scam' ? 'critical' : 'medium',
    title: `${module} · message removed`,
    description: `**${nameOf(message.member || message.author)}** posted a message matching **${verdict.label}**.`,
    thumbnail: message.author.displayAvatarURL?.({ size: 64, extension: 'png' }),
    fields: [
      { name: '💬 Channel', value: `<#${message.channel.id}>`, inline: true },
      { name: '🧹 Action', value: 'message deleted', inline: true },
    ],
  });
}

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (!message.guild || !message.author || message.author.bot || message.system) return;

    const settings = store.get(message.guild.id);
    const content = message.content || '';
    const prefix = settings.prefix || client.config.prefix;
    const botId = client.user?.id;

    // ── commands: prefix ("!help") or mention ("@SENTRIX help") ────────
    let commandText = null;
    let viaMention = false;

    if (prefix && content.toLowerCase().startsWith(prefix.toLowerCase())) {
      commandText = content.slice(prefix.length);
    } else if (botId && (content.startsWith(`<@${botId}>`) || content.startsWith(`<@!${botId}>`))) {
      commandText = content.replace(/^<@!?\d+>/, '');
      viaMention = true;
    }

    if (commandText !== null) {
      const parts = commandText.trim().split(/\s+/).filter(Boolean);
      const rawName = parts.shift();

      if (rawName) {
        const key = rawName.toLowerCase();
        const command = client.commands.get(key) || client.commands.get(client.aliases.get(key));
        if (command) {
          await executeCommand(client, command, buildContext(client, message));
          return;
        }
        if (viaMention) {
          await message
            .reply({ embeds: [info('Unknown command', `I don't know \`${rawName}\`.\nUse \`/help\` to see everything.`)] })
            .catch(() => {});
          return;
        }
      } else if (viaMention) {
        await message
          .reply({
            embeds: [
              info(
                'Here to help 🛡️',
                'Just type `/` in the message box and pick a command — no prefix needed.\n\n`/help` lists everything, `/security` shows the protection dashboard.'
              ),
            ],
          })
          .catch(() => {});
        return;
      }
    }

    if (!settings.guard) return;
    if (isDeveloper(message.author.id)) return;

    // ── scam links + filtered words ────────────────────────────────────
    const contentVerdict = scanMessage(message, settings);
    if (contentVerdict) {
      await handleThreat(message, contentVerdict, contentVerdict.type === 'scam' ? 'Anti-Scam' : 'AutoMod');
      return;
    }

    if (isWhitelisted(message.guild, settings, message.member)) return;
    if (isStaff(message.member, settings)) return; // trusted people are not rate limited

    // ── spam heuristics ────────────────────────────────────────────────
    const spam = antiSpam.evaluate(message, settings);
    if (spam) {
      logger.debug(`Spam verdict for ${message.author.tag}: ${spam.type}`);
      await handleThreat(message, spam, 'Anti-Spam');
    }
  },
};
