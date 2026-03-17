const ALLOWED_INTENTS = new Set(['confirm_order', 'change_address', 'cancel_order', 'repeat', 'unclear']);

class LLMService {
  constructor({ apiKey, model, logger }) {
    this.apiKey = apiKey;
    this.model = model;
    this.logger = logger;
  }

  heuristicIntent(text) {
    const source = (text || '').trim();
    const lower = source.toLowerCase();

    if (!lower) {
      return { intent: 'unclear' };
    }

    if (/(отмен|не надо|не хочу|откаж)/.test(lower)) {
      return { intent: 'cancel_order' };
    }

    if (/(повтори|еще раз|не расслышал)/.test(lower)) {
      return { intent: 'repeat' };
    }

    if (/(адрес|другой|помен|измени|на\s+улиц|дом\s+\d)/.test(lower)) {
      const addressMatch = source.match(/(?:адрес|на)\s*[:,-]?\s*(.+)$/i);
      const address = addressMatch?.[1]?.trim() || null;
      return address ? { intent: 'change_address', address } : { intent: 'change_address' };
    }

    if (/(да|верно|правильно|подтверждаю|все верно|ok|ок)/.test(lower)) {
      return { intent: 'confirm_order' };
    }

    return { intent: 'unclear' };
  }

  normalizeResult(result) {
    if (!result || typeof result !== 'object') {
      return { intent: 'unclear' };
    }

    const intent = ALLOWED_INTENTS.has(result.intent) ? result.intent : 'unclear';
    const normalized = { intent };

    if (intent === 'change_address' && typeof result.address === 'string' && result.address.trim()) {
      normalized.address = result.address.trim();
    }

    return normalized;
  }

  extractJson(text) {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      throw new Error('JSON not found in LLM response');
    }

    return JSON.parse(match[0]);
  }

  async detectIntent({ text, context }) {
    const fallback = this.heuristicIntent(text);

    if (!this.apiKey) {
      return this.normalizeResult(fallback);
    }

    const systemPrompt = [
      'Ты оператор пиццерии.',
      'Твоя задача:',
      '- подтвердить заказ',
      '- обработать изменения',
      'Отвечай строго JSON без пояснений.',
      'Разрешенные intent: confirm_order, change_address, cancel_order, repeat, unclear.',
      'Если intent change_address, добавь поле address.',
    ].join('\n');

    const userPrompt = JSON.stringify({ text, context });

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error('llm_api_error', { status: response.status, body: errorText });
        return this.normalizeResult(fallback);
      }

      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content || '{}';
      const parsed = this.extractJson(content);
      return this.normalizeResult(parsed);
    } catch (error) {
      this.logger.error('llm_exception', { message: error.message });
      return this.normalizeResult(fallback);
    }
  }
}

module.exports = LLMService;
