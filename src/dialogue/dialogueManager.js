const STATES = require('./states');

class DialogueManager {
  constructor({ llmService, crmClient, sessionManager, logger, maxAttempts = 3 }) {
    this.llmService = llmService;
    this.crmClient = crmClient;
    this.sessionManager = sessionManager;
    this.logger = logger;
    this.maxAttempts = maxAttempts;
  }

  buildOrderPhrase(session) {
    return [
      `Вы заказали: ${session.order?.pizza || 'пицца'}, ${session.order?.size || 'размер не указан'}.`,
      `Адрес: ${session.address || 'не указан'}.`,
      'Все верно?',
    ].join(' ');
  }

  async handleCallConnected(callId) {
    const session = await this.sessionManager.requireSession(callId);

    await this.sessionManager.updateSession(callId, { state: STATES.GREETING });
    const greeting = `Здравствуйте, ${session.customer_name || ''}! Это пиццерия. Вы оставляли заказ на сайте.`.trim();

    await this.sessionManager.updateSession(callId, { state: STATES.READ_ORDER });
    const orderText = this.buildOrderPhrase(session);

    await this.sessionManager.updateSession(callId, { state: STATES.ASK_CONFIRMATION });
    await this.sessionManager.updateSession(callId, { state: STATES.WAIT_RESPONSE });

    return [greeting, orderText];
  }

  async handleRecognizedText(callId, text) {
    const sanitizedText = (text || '').trim();

    if (!sanitizedText) {
      return this.handleUnclear(callId);
    }

    await this.sessionManager.appendHistory(callId, { speaker: 'customer', text: sanitizedText });
    const session = await this.sessionManager.requireSession(callId);

    const aiResult = await this.llmService.detectIntent({
      text: sanitizedText,
      context: {
        state: session.state,
        order: session.order,
        address: session.address,
      },
    });

    this.logger.info('intent_detected', aiResult, callId);

    switch (aiResult.intent) {
      case 'confirm_order':
        await this.sessionManager.updateSession(callId, { state: STATES.HANDLE_CONFIRMATION });
        await this.crmClient.updateOrderStatus(session.order_id, 'confirmed');
        await this.sessionManager.resetUnclearAttempts(callId);
        await this.sessionManager.updateSession(callId, { state: STATES.FINAL_CONFIRMATION });

        return {
          messages: ['Спасибо! Заказ подтвержден. Готовим пиццу и скоро привезем.'],
          endCall: true,
        };

      case 'change_address':
        if (!aiResult.address) {
          return this.handleUnclear(callId);
        }

        await this.sessionManager.updateSession(callId, { state: STATES.HANDLE_CORRECTION });
        await this.crmClient.updateAddress(session.order_id, aiResult.address);
        await this.sessionManager.updateSession(callId, {
          address: aiResult.address,
          state: STATES.FINAL_CONFIRMATION,
        });
        await this.sessionManager.resetUnclearAttempts(callId);

        return {
          messages: [
            `Обновил адрес на: ${aiResult.address}. Подтвердите, пожалуйста, заказ: ${session.order?.pizza || 'пицца'}, ${session.order?.size || 'размер'}?`,
          ],
          endCall: false,
        };

      case 'cancel_order':
        await this.crmClient.updateOrderStatus(session.order_id, 'cancelled');
        await this.sessionManager.updateSession(callId, { state: STATES.END });
        await this.sessionManager.resetUnclearAttempts(callId);

        return {
          messages: ['Понял, заказ отменен. Если передумаете, мы всегда на связи.'],
          endCall: true,
        };

      case 'repeat': {
        const current = await this.sessionManager.requireSession(callId);
        await this.sessionManager.resetUnclearAttempts(callId);
        return {
          messages: [this.buildOrderPhrase(current)],
          endCall: false,
        };
      }

      case 'unclear':
      default:
        return this.handleUnclear(callId);
    }
  }

  async handleUnclear(callId) {
    const attempts = await this.sessionManager.incrementUnclearAttempts(callId);

    if (attempts >= this.maxAttempts) {
      await this.sessionManager.updateSession(callId, { state: STATES.END });
      return {
        messages: ['Не удалось распознать ответ. Перевожу вас на оператора.'],
        endCall: true,
        transferToOperator: true,
      };
    }

    await this.sessionManager.updateSession(callId, { state: STATES.WAIT_RESPONSE });
    return {
      messages: ['Извините, не расслышал. Повторите, пожалуйста.'],
      endCall: false,
    };
  }
}

module.exports = DialogueManager;
