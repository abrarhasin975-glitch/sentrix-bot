'use strict';
const { createModuleCommand } = require('./_module');

module.exports = createModuleCommand({
  name: 'antinuke',
  aliases: ['an'],
  module: 'antiNuke',
  description: 'Anti-nuke: punish mass channel/role deletion, bans, webhooks and bot adds',
  intro: 'Every destructive audit-log action adds points. Reach the threshold and the actor is punished.',
  fields: [
    { key: 'threshold', label: 'Punish threshold (points)', type: 'integer', min: 1, max: 50 },
    { key: 'window', label: 'Time window (seconds)', type: 'integer', min: 3, max: 600 },
    { key: 'action', label: 'Punishment', type: 'choice', choices: ['ban', 'kick', 'timeout', 'strip', 'none'] },
    { key: 'punishBots', label: 'Punish bot accounts', type: 'boolean' },
    { key: 'protectPermissions', label: 'Permission monitoring', type: 'boolean' },
    { key: 'punishPermissionAbuse', label: 'Punish permission abuse', type: 'boolean' },
    { key: 'roleGuard', label: 'Role changes: only whitelisted', type: 'boolean' },
    { key: 'roleGuardAction', label: 'Role changes: punishment', type: 'choice', choices: ['strip', 'kick'] },
    { key: 'alertOnEveryAction', label: 'Log every destructive action', type: 'boolean' },
  ],
});
