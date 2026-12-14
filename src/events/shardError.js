'use strict';
const logger = require('../logger');

module.exports = {
  name: 'shardError',
  async execute(error, shardId) {
    logger.error(`Shard ${shardId} error:`, error.message || error);
  },
};
