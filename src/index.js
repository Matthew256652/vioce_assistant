const http = require('node:http');
const config = require('./config');
const logger = require('./utils/logger');

const InMemorySessionStore = require('./sessions/inMemorySessionStore');
const SessionManager = require('./sessions/sessionManager');
const MangoClient = require('./telephony/mangoClient');
const CRMClient = require('./crm/crmClient');
const LLMService = require('./ai/llm');
const STTService = require('./ai/stt');
const TTSService = require('./ai/tts');
const DialogueManager = require('./dialogue/dialogueManager');
const createApp = require('./server/createApp');
const WSGateway = require('./server/wsGateway');

async function start() {
  const store = new InMemorySessionStore();
  const sessionManager = new SessionManager({ store, logger });

  const mangoClient = new MangoClient({
    baseUrl: config.mango.baseUrl,
    apiKey: config.mango.apiKey,
    logger,
  });

  const crmClient = new CRMClient({
    baseUrl: config.crm.baseUrl,
    apiKey: config.crm.apiKey,
    logger,
  });

  const llmService = new LLMService({
    apiKey: config.llm.apiKey,
    model: config.llm.model,
    logger,
  });

  const sttService = new STTService({
    provider: config.stt.provider,
    apiKey: config.stt.apiKey,
    logger,
  });

  const ttsService = new TTSService({
    provider: config.tts.provider,
    apiKey: config.tts.apiKey,
    model: config.tts.model,
    voice: config.tts.voice,
    logger,
  });

  const dialogueManager = new DialogueManager({
    llmService,
    crmClient,
    sessionManager,
    logger,
    maxAttempts: 3,
  });

  const wsGatewayRef = { current: null };
  const app = createApp({
    logger,
    sessionManager,
    mangoClient,
    dialogueManager,
    sttService,
    ttsService,
    wsGatewayRef,
  });

  const server = http.createServer(app);
  wsGatewayRef.current = new WSGateway({
    server,
    sessionManager,
    logger,
    path: '/ws/audio',
  });

  server.listen(config.port, () => {
    logger.info('server_started', {
      port: config.port,
      websocket_path: '/ws/audio',
      stt_provider: config.stt.provider,
      tts_provider: config.tts.provider,
    });
  });
}

start().catch((error) => {
  logger.error('fatal_startup_error', { message: error.message, stack: error.stack });
  process.exitCode = 1;
});
