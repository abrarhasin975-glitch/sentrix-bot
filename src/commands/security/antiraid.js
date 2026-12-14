'use strict';
const { createModuleCommand } = require('./_module');

module.exports = createModuleCommand({
  name: 'antiraid',
  aliases: ['ar'],
  module: 'antiRaid',
  description: 'Anti-raid: stop join floods, throwaway accounts and mass-join attacks',
  intro: 'When too many accounts join at once the server enters **raid mode** and every new join is handled.',
  fields: [
    { key: 'joinThreshold', label: 'Joins before raid mode', type: 'integer', min: 2, max: 100 },
    { key: 'joinWindow', label: 'Detection window (seconds)', type: 'integer', min: 3, max: 300 },
    { key: 'raidCooldown', label: 'Raid mode duration (seconds)', type: 'integer', min: 10, max: 3600 },
    { key: 'action', label: 'Punishment', type: 'choice', choices: ['ban', 'kick', 'timeout', 'strip', 'none'] },
    { key: 'kickYoungAccounts', label: 'Block new accounts', type: 'boolean' },
    { key: 'minAccountAgeDays', label: 'Minimum account age (days)', type: 'integer', min: 0, max: 90 },
    { key: 'lockdownOnRaid', label: 'Lockdown on raid', type: 'boolean' },
    { key: 'alertOnJoin', label: 'Log every join', type: 'boolean' },
  ],
});
