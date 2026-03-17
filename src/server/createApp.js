const express = require('express');

function buildOrderValidation(body) {
  if (!body || typeof body !== 'object') {
    return 'Request body is required';
  }

  if (!body.order_id || !body.phone || !body.order || !body.address) {
    return 'Fields order_id, phone, order, address are required';
  }

  return null;
}

function createApp({
  logger,
  sessionManager,
  mangoClient,
  dialogueManager,
  sttService,
  ttsService,
  wsGatewayRef,
}) {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  async function emitBotMessages(callId, messages) {
    for (const text of messages) {
      await sessionManager.appendHistory(callId, { speaker: 'bot', text });
      const audioBuffer = await ttsService.synthesize(text);
      const payload = {
        event: 'bot_audio',
        call_id: callId,
        text,
        audio: ttsService.toBase64(audioBuffer),
      };

      const delivered = wsGatewayRef.current?.sendToCall(callId, payload);
      if (!delivered) {
        await sessionManager.enqueueOutbound(callId, payload);
      }
    }
  }

  async function processCustomerAudio(callId, audioChunkBase64, hintText, mimeType = 'audio/wav') {
    const audioBuffer = audioChunkBase64 ? Buffer.from(audioChunkBase64, 'base64') : Buffer.alloc(0);
    const text = await sttService.transcribe({ audioBuffer, hintText, mimeType });

    logger.info('stt_transcribed', { text }, callId);

    const result = await dialogueManager.handleRecognizedText(callId, text);
    await emitBotMessages(callId, result.messages || []);

    if (result.transferToOperator) {
      await mangoClient.transferToOperator(callId);
      logger.info('call_transferred_to_operator', {}, callId);
    }

    if (result.endCall) {
      await mangoClient.terminateCall(callId);
      await sessionManager.endSession(callId);
      logger.info('call_ended_by_dialogue', {}, callId);
    }
  }

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/start-call', async (req, res) => {
    const validationError = buildOrderValidation(req.body);
    if (validationError) {
      return res.status(400).json({ error: validationError });
    }

    try {
      const session = await sessionManager.createSession(req.body);
      const mangoResponse = await mangoClient.startCall({
        callId: session.call_id,
        phone: session.phone,
        customerName: session.customer_name,
        orderId: session.order_id,
      });

      await sessionManager.updateSession(session.call_id, {
        mango_call_id: mangoResponse.call_id || mangoResponse.callId || null,
      });

      logger.info('call_start_requested', { order_id: session.order_id, phone: session.phone }, session.call_id);
      return res.status(202).json({
        call_id: session.call_id,
        mango_call_id: mangoResponse.call_id || mangoResponse.callId || null,
        status: 'call_started',
      });
    } catch (error) {
      logger.error('start_call_failed', { message: error.message });
      return res.status(500).json({ error: 'Failed to start call' });
    }
  });

  app.post('/webhook/mango', async (req, res) => {
    const { event, call_id: callId, data = {} } = req.body || {};

    if (!event || !callId) {
      return res.status(400).json({ error: 'event and call_id are required' });
    }

    logger.info('mango_webhook_event', { event, data }, callId);

    try {
      switch (event) {
        case 'call_started':
          break;

        case 'call_connected': {
          const messages = await dialogueManager.handleCallConnected(callId);
          await emitBotMessages(callId, messages);
          break;
        }

        case 'audio_stream_start':
          logger.info('audio_stream_started', data, callId);
          break;

        case 'audio_chunk':
          await processCustomerAudio(callId, data.audio, data.text, data.mime_type);
          break;

        case 'call_ended':
          await sessionManager.endSession(callId);
          logger.info('call_ended', data, callId);
          break;

        default:
          logger.warn('unknown_webhook_event', { event }, callId);
      }

      return res.json({ ok: true });
    } catch (error) {
      logger.error('webhook_processing_error', { message: error.message, event }, callId);
      return res.status(500).json({ error: 'Webhook processing failed' });
    }
  });

  app.post('/ws/customer-text', async (req, res) => {
    const { call_id: callId, text } = req.body || {};
    if (!callId) {
      return res.status(400).json({ error: 'call_id is required' });
    }

    try {
      await processCustomerAudio(callId, null, text, 'text/plain');
      return res.json({ ok: true });
    } catch (error) {
      logger.error('customer_text_failed', { message: error.message }, callId);
      return res.status(500).json({ error: 'Failed to process customer text' });
    }
  });

  app.use((error, _req, res, _next) => {
    logger.error('unhandled_error', { message: error.message, stack: error.stack });
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

module.exports = createApp;
