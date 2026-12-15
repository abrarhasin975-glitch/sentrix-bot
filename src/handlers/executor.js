'use strict';
const { isStaff, isDeveloper, isTrusted } = require('../utils/permissions');
const { error } = require('../utils/embeds');
const logger = require('../logger');

async function executeCommand(client, command, ctx) {
  if (command.ownerOnly && !isDeveloper(ctx.author.id)) {
    await ctx.reply({ embeds: [error('Owner only', 'This command is restricted to the bot developer.')] });
    return;
  }

  // Security commands are whitelist-only: Administrator alone is not enough.
  if (command.adminOnly && command.category === 'security' && !isTrusted(ctx.member, ctx.settings)) {
    await ctx.reply({
      embeds: [
        error(
          'Whitelist only',
          'Only the server owner and **whitelisted** members can configure SENTRIX. Ask an owner or a whitelisted admin to add you from the dashboard.'
        ),
      ],
    });
    return;
  }

  if (command.adminOnly && !isStaff(ctx.member, ctx.settings)) {
    await ctx.reply({ embeds: [error('Missing permission', 'You need the **Manage Server** permission (or to be whitelisted) to use this command.')] });
    return;
  }

  const cooldownMs = command.cooldown || 1500;
  const key = `${ctx.author.id}:${command.name}`;
  if (!isStaff(ctx.member, ctx.settings)) {
    const last = client.cooldowns.get(key) || 0;
    if (Date.now() - last < cooldownMs) {
      await ctx.reply({ embeds: [error('Slow down', 'You are using that command too quickly.')] });
      return;
    }
    client.cooldowns.set(key, Date.now());
    setTimeout(() => client.cooldowns.delete(key), cooldownMs).unref?.();
  }

  try {
    await command.execute(ctx);
  } catch (err) {
    logger.error(`Command "${command.name}" failed:`, err);
    await ctx.reply({
      embeds: [error('Command failed', `\`\`\`${String(err.message || err).slice(0, 400)}\`\`\``)],
    });
  }
}

module.exports = { executeCommand };
