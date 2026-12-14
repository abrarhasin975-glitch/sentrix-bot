'use strict';
const logger = require('../logger');
const permissionMonitor = require('../security/permissionMonitor');

module.exports = {
  name: 'roleCreate',
  async execute(role) {
    try {
      await permissionMonitor.onRoleCreate(role);
    } catch (err) {
      logger.error(`Permission monitor (role create) failed in ${role.guild?.name}:`, err);
    }
  },
};
