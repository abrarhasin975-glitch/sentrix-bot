'use strict';
const logger = require('../logger');
const permissionMonitor = require('../security/permissionMonitor');

module.exports = {
  name: 'roleUpdate',
  async execute(oldRole, newRole) {
    try {
      await permissionMonitor.onRoleUpdate(oldRole, newRole);
    } catch (err) {
      logger.error(`Permission monitor (role update) failed in ${newRole.guild?.name}:`, err);
    }
  },
};
