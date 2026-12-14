'use strict';
const { info } = require('../../utils/embeds');
const { formatDuration } = require('../../utils/time');

module.exports = {
  name: 'ping',
  aliases: ['latency', 'uptime'],
  description: 'Show latency, uptime and how many servers the bot protects',
  category: 'general',
  usage: 'ping',
  slash: [],
  async execute(ctx) {
    const started = Date.now();
    const sent = await ctx.reply({ content: '🏓 Pinging…' });
    const roundTrip = Date.now() - started;

    const embed = info('Pong!', null, [
      { name: 'Gateway', value: `\`${Math.round(ctx.client.ws.ping)}ms\``, inline: true },
      { name: 'Round trip', value: `\`${roundTrip}ms\``, inline: true },
      { name: 'Uptime', value: `\`${formatDuration(ctx.client.uptime)}\``, inline: true },
      { name: 'Servers', value: `\`${ctx.client.guilds.cache.size}\``, inline: true },
      { name: 'Members', value: `\`${ctx.client.guilds.cache.reduce((total, g) => total + g.memberCount, 0)}\``, inline: true },
      { name: 'Memory', value: `\`${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB\``, inline: true },
    ]);

    if (sent && typeof sent.edit === 'function') {
      await sent.edit({ content: null, embeds: [embed] }).catch(() => {});
    } else {
      await ctx.reply({ embeds: [embed] });
    }
  },
};
