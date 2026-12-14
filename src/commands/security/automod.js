'use strict';
const store = require('../../database');
const { createModuleCommand } = require('./_module');
const { success, error, info } = require('../../utils/embeds');

const base = createModuleCommand({
  name: 'automod',
  aliases: ['filter'],
  module: 'automod',
  description: 'Automod: filtered words and what to do when one appears',
  intro: 'Manage the word list with `/automod word-add`, `word-remove`, `word-list` or `word-reset`.',
  fields: [
    { key: 'action', label: 'Action on filtered word', type: 'choice', choices: ['delete', 'timeout', 'kick', 'ban', 'none'] },
    { key: 'timeoutMinutes', label: 'Timeout length (minutes)', type: 'integer', min: 1, max: 40320 },
  ],
  extraSubcommands: [
    {
      type: 'subcommand',
      name: 'word-add',
      description: 'Add one or more words to the filter',
      options: [{ name: 'words', type: 'string', description: 'Word(s), separated by spaces', required: true }],
    },
    {
      type: 'subcommand',
      name: 'word-remove',
      description: 'Remove one or more words from the filter',
      options: [{ name: 'words', type: 'string', description: 'Word(s), separated by spaces', required: true }],
    },
    { type: 'subcommand', name: 'word-list', description: 'Show every filtered word' },
    { type: 'subcommand', name: 'word-reset', description: 'Restore the default word list' },
  ],
});

base.usage += '\n`automod word add|remove|list|reset [word]` — manage the filtered words';

async function handleWords(ctx, args) {
  const joined = args.join(' ').trim();
  const [rawAction, ...rest] = joined.split(/\s+/).filter(Boolean);
  const action = (rawAction || 'list').toLowerCase();
  const words = ctx.settings.automod.words;
  const input = rest.join(' ').trim();

  if (action === 'list' || action === 'show' || action === 'word-list') {
    const preview = words.slice(0, 80).map((w) => `\`${w}\``).join(', ');
    return ctx.reply({
      embeds: [
        info(
          'Filtered words',
          `${words.length} word(s) in this server's filter.\n\n${preview || '*list is empty*'}${words.length > 80 ? '\n…' : ''}`
        ),
      ],
    });
  }

  if (action === 'reset' || action === 'word-reset') {
    const defaults = require('../../../config/default').defaults.automod.words;
    ctx.settings.automod.words = [...defaults];
    store.save(ctx.guild.id);
    return ctx.reply({ embeds: [success('Filter reset', `Restored the default list (${defaults.length} words).`)] });
  }

  if (!['add', 'remove', 'delete', 'del', 'word-add', 'word-remove'].includes(action)) {
    return ctx.reply({
      embeds: [error('Unknown option', 'Use `/automod word-add`, `word-remove`, `word-list` or `word-reset`.')],
    });
  }

  const incoming = input.split(/[,\s]+/).map((w) => w.trim().toLowerCase()).filter(Boolean);
  if (!incoming.length) {
    return ctx.reply({ embeds: [error('Word required', 'Provide at least one word.')] });
  }

  if (action === 'add' || action === 'word-add') {
    const added = incoming.filter((w) => !words.includes(w));
    words.push(...added);
    store.save(ctx.guild.id);
    return ctx.reply({
      embeds: [
        success(
          added.length ? 'Words added' : 'Already filtered',
          added.length ? added.map((w) => `\`${w}\``).join(', ') : 'Those words are already in the list.'
        ),
      ],
    });
  }

  const before = words.length;
  for (const word of incoming) {
    const index = words.indexOf(word);
    if (index !== -1) words.splice(index, 1);
  }
  store.save(ctx.guild.id);
  return ctx.reply({
    embeds: [
      success(
        'Words removed',
        before - words.length
          ? `Removed ${before - words.length} word(s). ${words.length} remain.`
          : 'None of those words were in the list.'
      ),
    ],
  });
}

const run = base.execute;
base.execute = async (ctx) => {
  const sub = (ctx.args[0] || '').toLowerCase();

  if (sub === 'word' || sub === 'words' || sub === 'filter') {
    return handleWords(ctx, ctx.args.slice(1));
  }
  if (sub.startsWith('word-')) {
    // slash subcommands: word-add / word-remove / word-list / word-reset
    return handleWords(ctx, [sub, ...ctx.args.slice(1)]);
  }
  return run(ctx);
};

module.exports = base;
