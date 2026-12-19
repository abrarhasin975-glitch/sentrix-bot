'use strict';
const { EmbedBuilder } = require('discord.js');

/**
 * Shared colour palette. Every module gets its own accent so an alert is
 * recognisable from the colour alone.
 */
const colors = {
  brand: 0x5865f2,
  success: 0x57f287,
  warning: 0xfee75c,
  danger: 0xed4245,
  info: 0x3498db,
  muted: 0x2b2d31,
  raid: 0x9b59b6,
  nuke: 0xff5d5d,
  spam: 0xf5a623,
  automod: 0x1abc9c,
  guard: 0xe0345a,
};

const FOOTER = 'SENTRIX • Security';

/**
 * Human display name – never the numeric ID.
 * Works with a GuildMember, a User, or anything carrying `.user`.
 */
function nameOf(target) {
  if (!target) return 'Unknown user';
  const user = target.user || target;
  const candidates = [target.displayName, target.nickname, user.globalName, user.displayName, user.username];
  const name = candidates.find((value) => typeof value === 'string' && value.trim());
  if (name) return name;
  if (typeof user.tag === 'string' && user.tag) return user.tag.split('#')[0];
  return 'Unknown user';
}

/** Accent colour for a protection module. */
function moduleColor(module) {
  const key = String(module || '').toLowerCase();
  if (key.includes('nuke')) return colors.nuke;
  if (key.includes('raid')) return colors.raid;
  if (key.includes('spam')) return colors.spam;
  if (key.includes('automod') || key.includes('scam')) return colors.automod;
  if (key.includes('role')) return colors.guard;
  if (key.includes('permission')) return colors.warning;
  return colors.brand;
}

function build(color, title, description, fields) {
  const embed = new EmbedBuilder().setColor(color).setTimestamp().setFooter({ text: FOOTER });
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (fields && fields.length) embed.addFields(fields.filter(Boolean));
  return embed;
}

const factory = (color, icon) => (title, description, fields) =>
  build(color, title ? `${icon} ${title}` : undefined, description, fields);

module.exports = {
  colors,
  FOOTER,
  nameOf,
  moduleColor,
  build,
  success: factory(colors.success, '✅'),
  error: factory(colors.danger, '⛔'),
  warning: factory(colors.warning, '⚠️'),
  info: factory(colors.info, 'ℹ️'),
  brand: factory(colors.brand, '🛡️'),
  plain: (title, description, fields) => build(colors.muted, title, description, fields),
};
