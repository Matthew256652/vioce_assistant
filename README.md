# Voice AI backend for pizza order confirmation

Backend service for automated calls that confirm pizza orders from a website.

## Stack

- Node.js 18+
- Express REST API
- WebSocket (audio streaming)
- JSON contracts
- Integrations: Mango Office, CRM, LLM/STT/TTS

## Project structure

```text
src/
  server/
  telephony/
  ai/
  dialogue/
  crm/
  sessions/
  utils/
```

## Install

```bash
npm install
cp .env.example .env
npm run start
```

## Main endpoints

### Start call

`POST /start-call`

```json
{
  "order_id": "12345",
  "phone": "+79991234567",
  "customer_name": "Иван",
  "order": {
    "pizza": "Пепперони",
    "size": "30см"
  },
  "address": "Москва, Ленина 12"
}
```

### Mango webhook

`POST /webhook/mango`

Supported events:

- `call_started`
- `call_connected`
- `audio_stream_start`
- `audio_chunk`
- `call_ended`

### WebSocket stream

`GET /ws/audio?call_id=<call_id>`

Server sends:

```json
{
  "event": "bot_audio",
  "call_id": "abc123",
  "text": "Спасибо! Заказ подтвержден.",
  "audio": "<base64>"
}
```

## Dialogue behavior

State machine:

- `INIT`
- `GREETING`
- `READ_ORDER`
- `ASK_CONFIRMATION`
- `WAIT_RESPONSE`
- `HANDLE_CONFIRMATION`
- `HANDLE_CORRECTION`
- `FINAL_CONFIRMATION`
- `END`

Intents:

- `confirm_order`
- `change_address`
- `cancel_order`
- `repeat`
- `unclear`

AI output format:

```json
{
  "intent": "change_address",
  "address": "Москва, Ленина 14"
}
```

## Notes

- By default, STT and TTS are in mock mode (`STT_PROVIDER=mock`, `TTS_PROVIDER=mock`).
- Sessions are isolated in `sessions/sessionManager.js` and can be moved to Redis without touching business logic.
- Max unclear attempts: 3, then transfer to operator.
- Structured logging format:

```json
{
  "timestamp": "",
  "call_id": "",
  "event": "",
  "data": {}
}
```
