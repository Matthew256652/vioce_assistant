const { randomUUID } = require('node:crypto');

class MangoClient {
  constructor({ baseUrl, apiKey, logger }) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.logger = logger;
  }

  async request(path, payload) {
    if (!this.baseUrl) {
      this.logger.info('mango_mock_request', { path, payload });
      return { ok: true, call_id: `mango-${randomUUID()}` };
    }

    const url = `${this.baseUrl.replace(/\/$/, '')}${path}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Mango API failed: ${response.status} ${body}`);
    }

    return response.json().catch(() => ({ ok: true }));
  }

  async startCall({ callId, phone, customerName, orderId }) {
    return this.request('/calls/start', {
      call_id: callId,
      phone,
      customer_name: customerName,
      order_id: orderId,
    });
  }

  async terminateCall(callId) {
    return this.request('/calls/end', { call_id: callId });
  }

  async transferToOperator(callId) {
    return this.request('/calls/transfer', { call_id: callId });
  }
}

module.exports = MangoClient;
