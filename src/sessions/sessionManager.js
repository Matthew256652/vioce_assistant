const { randomUUID } = require('node:crypto');
const STATES = require('../dialogue/states');

class SessionManager {
  constructor({ store, logger }) {
    this.store = store;
    this.logger = logger;
  }

  async createSession(payload) {
    const callId = randomUUID();
    const session = {
      call_id: callId,
      order_id: payload.order_id,
      customer_name: payload.customer_name,
      phone: payload.phone,
      state: STATES.INIT,
      order: payload.order,
      address: payload.address,
      history: [],
      unclear_attempts: 0,
      outbound_queue: [],
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    await this.store.create(session);
    this.logger.info('session_created', { order_id: payload.order_id }, callId);
    return session;
  }

  async getSession(callId) {
    return this.store.get(callId);
  }

  async requireSession(callId) {
    const session = await this.getSession(callId);
    if (!session) {
      throw new Error(`Session not found for call_id=${callId}`);
    }

    return session;
  }

  async updateSession(callId, patch) {
    const session = await this.store.update(callId, (current) => ({
      ...current,
      ...patch,
      updated_at: new Date().toISOString(),
    }));

    return session;
  }

  async appendHistory(callId, entry) {
    return this.store.update(callId, (current) => ({
      ...current,
      history: [
        ...current.history,
        {
          timestamp: new Date().toISOString(),
          ...entry,
        },
      ],
      updated_at: new Date().toISOString(),
    }));
  }

  async incrementUnclearAttempts(callId) {
    const session = await this.store.update(callId, (current) => ({
      ...current,
      unclear_attempts: current.unclear_attempts + 1,
      updated_at: new Date().toISOString(),
    }));

    return session ? session.unclear_attempts : 0;
  }

  async resetUnclearAttempts(callId) {
    return this.updateSession(callId, { unclear_attempts: 0 });
  }

  async enqueueOutbound(callId, payload) {
    return this.store.update(callId, (current) => ({
      ...current,
      outbound_queue: [...current.outbound_queue, payload],
      updated_at: new Date().toISOString(),
    }));
  }

  async drainOutbound(callId) {
    const session = await this.requireSession(callId);
    const queue = session.outbound_queue || [];
    await this.updateSession(callId, { outbound_queue: [] });
    return queue;
  }

  async endSession(callId) {
    await this.updateSession(callId, { state: STATES.END });
  }
}

module.exports = SessionManager;
