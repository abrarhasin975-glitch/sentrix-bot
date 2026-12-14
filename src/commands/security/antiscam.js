'use strict';
const { createModuleCommand } = require('./_module');

module.exports = createModuleCommand({
  name: 'antiscam',
  aliases: ['ascam'],
  module: 'antiScam',
  description: 'Anti-scam: detect phishing links, fake nitro gifts and crypto scams',
  intro: 'Messages are matched against known scam patterns and phishing hosts. Deletion happens instantly.',
  fields: [
    { key: 'action', label: 'Punishment', type: 'choice', choices: ['ban', 'kick', 'timeout', 'strip', 'none'] },
    { key: 'deleteMessage', label: 'Delete the message', type: 'boolean' },
    { key: 'scanLinks', label: 'Scan links', type: 'boolean' },
  ],
});
