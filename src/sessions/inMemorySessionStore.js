class InMemorySessionStore {
  constructor() {
    this.sessions = new Map();
  }

  async create(session) {
    this.sessions.set(session.call_id, session);
    return session;
  }

  async get(callId) {
    return this.sessions.get(callId) || null;
  }

  async update(callId, update) {
    const current = await this.get(callId);
    if (!current) {
      return null;
    }

    const next = typeof update === 'function' ? update(current) : { ...current, ...update };
    this.sessions.set(callId, next);
    return next;
  }

  async delete(callId) {
    this.sessions.delete(callId);
  }
}

module.exports = InMemorySessionStore;
