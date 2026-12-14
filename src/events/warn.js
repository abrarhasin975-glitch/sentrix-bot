'use strict';
const logger = require('../logger');

module.exports = {
  name: 'warn',
  async execute(info) {
    logger.warn('Gateway warning:', info);
  },
};
