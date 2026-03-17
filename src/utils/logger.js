function emit(level, payload) {
  const line = {
    timestamp: new Date().toISOString(),
    level,
    ...payload,
  };

  const serialized = JSON.stringify(line);
  if (level === 'error') {
    console.error(serialized);
    return;
  }

  console.log(serialized);
}

const logger = {
  info(event, data = {}, callId = '') {
    emit('info', { call_id: callId, event, data });
  },

  warn(event, data = {}, callId = '') {
    emit('warn', { call_id: callId, event, data });
  },

  error(event, data = {}, callId = '') {
    emit('error', { call_id: callId, event, data });
  },
};

module.exports = logger;
