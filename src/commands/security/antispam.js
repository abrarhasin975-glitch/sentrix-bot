'use strict';
const { createModuleCommand } = require('./_module');

module.exports = createModuleCommand({
  name: 'antispam',
  aliases: ['as'],
  module: 'antiSpam',
  description: 'Anti-spam: flood, duplicate messages, mass mentions, emoji spam and invites',
  intro: 'Heuristics run per message. Staff and whitelisted members are exempt.',
  fields: [
    { key: 'maxMessages', label: 'Messages per window', type: 'integer', min: 2, max: 50 },
    { key: 'window', label: 'Window (seconds)', type: 'integer', min: 1, max: 120 },
    { key: 'duplicateLimit', label: 'Repeated message limit', type: 'integer', min: 2, max: 20 },
    { key: 'maxMentions', label: 'Max mentions per message', type: 'integer', min: 1, max: 50 },
    { key: 'maxEmojis', label: 'Max emojis per message', type: 'integer', min: 1, max: 100 },
    { key: 'action', label: 'Punishment', type: 'choice', choices: ['timeout', 'ban', 'kick', 'strip', 'none'] },
    { key: 'timeoutMinutes', label: 'Timeout length (minutes)', type: 'integer', min: 1, max: 40320 },
    { key: 'antiInvite', label: 'Block invite links', type: 'boolean' },
    { key: 'antiCaps', label: 'Delete shouty messages', type: 'boolean' },
  ],
});
