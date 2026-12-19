'use strict';
const store = require('../database');
const logger = require('../logger');
const { auditLog } = require('../security/alerts');
const permissionMonitor = require('../security/permissionMonitor');
const { nameOf } = require('../utils/embeds');
const roleName = (role) => `**@${role.name}**`;

module.exports = {
  name: 'guildMemberUpdate',
  async execute(oldMember, newMember) {
    const guild = newMember.guild;
    const settings = store.get(guild.id);
    if (!settings.guard) return;

    // permission escalation: a dangerous role was handed out
    try {
      await permissionMonitor.onMemberRoles(oldMember, newMember);
    } catch (err) {
      logger.error(`Permission monitor (member) failed in ${guild.name}:`, err);
    }

    if (!settings.channels.log) return;

    if (oldMember.nickname !== newMember.nickname) {
      await auditLog(guild, {
        title: '📝 Nickname changed',
        color: 0x3498db,
        thumbnail: newMember.user?.displayAvatarURL?.({ size: 64, extension: 'png' }),
        description: `**${nameOf(newMember)}** changed their nickname.`,
        fields: [
          { name: '⬅️ Before', value: oldMember.nickname ? `**${oldMember.nickname}**` : '*none*', inline: true },
          { name: '➡️ After', value: newMember.nickname ? `**${newMember.nickname}**` : '*none*', inline: true },
        ],
      });
    }

    const added = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id));
    const removed = oldMember.roles.cache.filter((role) => !newMember.roles.cache.has(role.id));

    if (added.size || removed.size) {
      await auditLog(guild, {
        title: '🎭 Member roles updated',
        color: added.size ? 0x57f287 : 0xf59e0b,
        thumbnail: newMember.user?.displayAvatarURL?.({ size: 64, extension: 'png' }),
        description: `Roles for **${nameOf(newMember)}** were updated.`,
        fields: [
          added.size ? { name: '➕ Added', value: added.map(roleName).join(', ').slice(0, 1000) } : null,
          removed.size ? { name: '➖ Removed', value: removed.map(roleName).join(', ').slice(0, 1000) } : null,
        ].filter(Boolean),
      });
    }
  },
};
