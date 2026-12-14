'use strict';

/**
 * Small fixed-window, weighted counter used by anti-nuke & the permission
 * monitor. Key format: `${guildId}:${userId}`.
 */
const buckets = new Map();

function bump(guildId, userId, weight = 1, windowMs = 15_000) {
  const key = `${guildId}:${userId}`;
  const now = Date.now();
  let bucket = buckets.get(key);

  if (!bucket || now - bucket.start > windowMs) {
    bucket = { count: 0, start: now, windowMs };
  }

  bucket.count += weight;
  buckets.set(key, bucket);
  return bucket.count;
}

function peek(guildId, userId) {
  const bucket = buckets.get(`${guildId}:${userId}`);
  return bucket ? bucket.count : 0;
}

function reset(guildId, userId) {
  buckets.delete(`${guildId}:${userId}`);
}

// keep memory flat
const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (now - bucket.start > bucket.windowMs * 4) buckets.delete(key);
  }
}, 60_000);
if (sweeper.unref) sweeper.unref();

module.exports = { bump, peek, reset, buckets };
