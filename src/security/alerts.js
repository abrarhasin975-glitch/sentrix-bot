'use strict';
const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const config = require('../../config/default');
const store = require('../database');
const logger = require('../logger');
const events = require('./events');

function record(guild, { type, severity, title, description }) {
  events.add({
    type,
    severity,
    guildId: guild.id,
    guildName: guild.name,
    module: String(title || '').split(' · ')[0] || 'Guard',
    title: String(title || '').slice(0, 160),
    message: String(description || '').replace(/<@!?(\d+)>/g, '@user').slice(0, 300),
  });
}

async function resolveChannel(guild, id) {
  if (!id) return null;
  const channel = guild.channels.cache.get(id) || (await guild.channels.fetch(id).catch(() => null));
  if (!channel) return null;
  if (!channel.isTextBased() || channel.isThread() || channel.isVoiceBased()) return null;

  const me = guild.members.me;
  const perms = me ? channel.permissionsFor(me) : null;
  if (perms && !(perms.has(PermissionFlagsBits.SendMessages) && perms.has(PermissionFlagsBits.EmbedLinks))) {
    return null;
  }
  return channel;
}

/**
 * Security alert ("something is happening NOW").
 * Delivered to the alert channel, falling back to the audit log channel.
 */
async function securityAlert(guild, { severity = 'high', title, description, fields = [], log = true }) {
  if (log) record(guild, { type: 'alert', severity, title, description });

  const settings = store.get(guild.id);
  const channel = await resolveChannel(guild, settings.channels.alert || settings.channels.log);
  if (!channel) return false;

  const theme = config.severityColors[severity] ? severity : 'high';
  const embed = new EmbedBuilder()
    .setColor(config.severityColors[theme])
    .setTitle(`${severityIcon(severity)} ${title}`)
    .setTimestamp();

  if (description) embed.setDescription(description.slice(0, 4000));
  if (fields.length) embed.addFields(fields.slice(0, 20));
  embed.setFooter({ text: 'Sentinel Guard · Security' });

  try {
    await channel.send({ embeds: [embed] });
    return true;
  } catch (err) {
    logger.warn(`Failed to send security alert in ${guild.name}: ${err.message}`);
    return false;
  }
}

/**
 * Detailed audit log entry (low key, muted colour).
 */
async function auditLog(guild, { title, description, fields = [] }) {
  events.add({
    type: 'log',
    severity: 'info',
    guildId: guild.id,
    guildName: guild.name,
    module: 'Audit',
    title: String(title || 'Audit log').slice(0, 160),
    message: String(description || '').replace(/<@!?(\d+)>/g, '@user').slice(0, 300),
  });

  const settings = store.get(guild.id);
  const channel = await resolveChannel(guild, settings.channels.log);
  if (!channel) return false;

  const embed = new EmbedBuilder()
    .setColor(config.colors.muted)
    .setTitle(title)
    .setTimestamp();

  if (description) embed.setDescription(description.slice(0, 4000));
  if (fields.length) embed.addFields(fields.filter(Boolean).slice(0, 20));
  embed.setFooter({ text: 'Audit Log' });

  try {
    await channel.send({ embeds: [embed] });
    return true;
  } catch (err) {
    logger.debug(`Failed to send audit log in ${guild.name}: ${err.message}`);
    return false;
  }
}

function severityIcon(severity) {
  return { critical: '🚨', high: '🔥', medium: '⚠️', low: '🛡️', info: 'ℹ️' }[severity] || '🔥';
}

module.exports = { securityAlert, auditLog };
