class CRMClient {
  constructor({ baseUrl, apiKey, logger }) {
    this.baseUrl = baseUrl;
    this.apiKey = apiKey;
    this.logger = logger;
  }

  async request(path, payload) {
    if (!this.baseUrl) {
      this.logger.info('crm_mock_request', { path, payload });
      return { ok: true, mock: true };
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
      throw new Error(`CRM API failed: ${response.status} ${body}`);
    }

    return response.json().catch(() => ({ ok: true }));
  }

  async updateOrderStatus(orderId, status) {
    return this.request('/order/status', { order_id: orderId, status });
  }

  async updateAddress(orderId, address) {
    return this.request('/order/address', { order_id: orderId, address });
  }
}

module.exports = CRMClient;
