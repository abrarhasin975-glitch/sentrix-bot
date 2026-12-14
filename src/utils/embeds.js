const { EmbedBuilder } = require('discord.js');

const colors = {
  brand: 0x5865f2,
  success: 0x57f287,
  warning: 0xfee75c,
  danger: 0xed4245,
  info: 0x3498db,
  muted: 0x2b2d31,
};

const severity = {
  critical: { color: 0xed4245, icon: '🚨' },
  high: { color: 0xff7a45, icon: '🔥' },
  medium: { color: 0xfee75c, icon: '⚠️' },
  low: { color: 0x57f287, icon: '🛡️' },
  info: { color: 0x3498db, icon: 'ℹ️' },
};

function build(color, title, description, fields) {
  const embed = new EmbedBuilder().setColor(color).setTimestamp();
  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (fields && fields.length) embed.addFields(fields);
  return embed;
}

const factory = (color, icon) => (title, description, fields) =>
  build(color, title ? `${icon} ${title}` : undefined, description, fields);

module.exports = {
  colors,
  severity,
  build,
  success: factory(colors.success, '✅'),
  error: factory(colors.danger, '⛔'),
  warning: factory(colors.warning, '⚠️'),
  info: factory(colors.info, 'ℹ️'),
  brand: factory(colors.brand, '🛡️'),
  plain: (title, description, fields) => build(colors.muted, title, description, fields),
};
