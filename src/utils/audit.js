const logger = require('../logger');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Find who performed a given audit-log action on a target.
 * Discord sometimes needs a few hundred milliseconds before the entry exists,
 * so this retries a couple of times.
 */
async function findExecutor(guild, type, targetId, { maxAgeMs = 15_000, attempts = 3, delay = 700 } = {}) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const logs = await guild.fetchAuditLogs({ type, limit: 8 });
      const entry = logs.entries.find(
        (e) => e.targetId === targetId && Date.now() - e.createdTimestamp <= maxAgeMs
      );
      if (entry) return { executorId: entry.executorId, entry };
    } catch (err) {
      logger.debug('fetchAuditLogs failed:', err.message);
      return null;
    }
    if (attempt < attempts - 1) await sleep(delay);
  }
  return null;
}

module.exports = { findExecutor };
