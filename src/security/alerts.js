'use strict';
const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const config = require('../../config/default');
const store = require('../database');
const logger = require('../logger');
const events = require('./events');
const { FOOTER, colors } = require('../utils/embeds');

const SEVERITY = {
  critical: { color: 0xed4245, icon: '🚨', label: 'CRITICAL' },
  high: { color: 0xff7a45, icon: '⚠️', label: 'HIGH' },
  medium: { color: 0xfee75c, icon: '🔔', label: 'MEDIUM' },
  low: { color: 0x57f287, icon: '✅', label: 'LOW' },
  info: { color: 0x3498db, icon: 'ℹ️', label: 'INFO' },
};

function theme(severity) {
  return SEVERITY[severity] || SEVERITY.high;
}

function cleanActivity(text) {
  return String(text || '')
    .replace(/<@&\d+>/g, '@role')
    .replace(/<@!?\d+>/g, '@user')
    .replace(/<#\d+>/g, '#channel')
    .replace(/`\d{15,25}`/g, '')
    .trim();
}

function record(guild, { type, severity, title, description }) {
  events.add({
    type,
    severity,
    guildId: guild.id,
    guildName: guild.name,
    module: String(title || '').split(' · ')[0] || 'Guard',
    title: String(title || '').slice(0, 160),
    message: cleanActivity(description).slice(0, 300),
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
async function securityAlert(guild, { severity = 'high', title, description, fields = [], thumbnail, color, log = true }) {
  if (log) record(guild, { type: 'alert', severity, title, description });

  const settings = store.get(guild.id);
  const channel = await resolveChannel(guild, settings.channels.alert || settings.channels.log);
  if (!channel) return false;

  const look = theme(severity);
  const embed = new EmbedBuilder()
    .setColor(color || look.color)
    .setTitle(`${look.icon} ${title}`)
    .setFooter({ text: `${FOOTER} · ${look.label}` })
    .setTimestamp();

  if (description) embed.setDescription(description.slice(0, 4000));
  if (fields.length) embed.addFields(fields.filter(Boolean).slice(0, 20));
  if (thumbnail) embed.setThumbnail(thumbnail);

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
async function auditLog(guild, { title, description, fields = [], color, thumbnail }) {
  events.add({
    type: 'log',
    severity: 'info',
    guildId: guild.id,
    guildName: guild.name,
    module: 'Audit',
    title: String(title || 'Audit log').slice(0, 160),
    message: cleanActivity(description).slice(0, 300),
  });

  const settings = store.get(guild.id);
  const channel = await resolveChannel(guild, settings.channels.log);
  if (!channel) return false;

  const embed = new EmbedBuilder()
    .setColor(color || colors.brand)
    .setTitle(title)
    .setFooter({ text: 'SENTRIX • Audit log' })
    .setTimestamp();

  if (description) embed.setDescription(description.slice(0, 4000));
  if (fields.length) embed.addFields(fields.filter(Boolean).slice(0, 20));
  if (thumbnail) embed.setThumbnail(thumbnail);

  try {
    await channel.send({ embeds: [embed] });
    return true;
  } catch (err) {
    logger.debug(`Failed to send audit log in ${guild.name}: ${err.message}`);
    return false;
  }
}

module.exports = { securityAlert, auditLog, SEVERITY };
