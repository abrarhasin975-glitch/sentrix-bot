const COLORS = {
  reset: '\x1b[0m',
  gray: '\x1b[90m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  white: '\x1b[37m',
};

const support = process.stdout.isTTY !== false;

function stamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function paint(color, text) {
  return support ? `${color}${text}${COLORS.reset}` : text;
}

function line(color, tag, args) {
  const msg = args
    .map((a) => (a instanceof Error ? a.stack || a.message : typeof a === 'string' ? a : JSON.stringify(a)))
    .join(' ');
  console.log(`${paint(COLORS.gray, stamp())} ${paint(color, tag)} ${msg}`);
}

module.exports = {
  info: (...a) => line(COLORS.cyan, '[INFO ]', a),
  ready: (...a) => line(COLORS.green, '[READY]', a),
  warn: (...a) => line(COLORS.yellow, '[WARN ]', a),
  error: (...a) => line(COLORS.red, '[ERROR]', a),
  guard: (...a) => line(COLORS.magenta, '[GUARD]', a),
  debug: (...a) => {
    if (process.env.DEBUG) line(COLORS.gray, '[DEBUG]', a);
  },
};
