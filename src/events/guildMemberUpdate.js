'use strict';
const store = require('../database');
const logger = require('../logger');
const { auditLog } = require('../security/alerts');
const permissionMonitor = require('../security/permissionMonitor');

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
        description: `<@${newMember.id}>`,
        fields: [
          { name: 'Before', value: oldMember.nickname ? `\`${oldMember.nickname}\`` : '*none*', inline: true },
          { name: 'After', value: newMember.nickname ? `\`${newMember.nickname}\`` : '*none*', inline: true },
        ],
      });
    }

    const added = newMember.roles.cache.filter((role) => !oldMember.roles.cache.has(role.id));
    const removed = oldMember.roles.cache.filter((role) => !newMember.roles.cache.has(role.id));

    if (added.size || removed.size) {
      await auditLog(guild, {
        title: '🎭 Member roles updated',
        description: `<@${newMember.id}> · ${newMember.user.tag}`,
        fields: [
          added.size ? { name: 'Added', value: added.map((r) => `<@&${r.id}>`).join(', ').slice(0, 1000) } : null,
          removed.size ? { name: 'Removed', value: removed.map((r) => `<@&${r.id}>`).join(', ').slice(0, 1000) } : null,
        ].filter(Boolean),
      });
    }
  },
};
