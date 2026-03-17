const config = {
  port: Number.parseInt(process.env.PORT || '3000', 10),
  mango: {
    baseUrl: process.env.MANGO_API_URL || '',
    apiKey: process.env.MANGO_API_KEY || '',
  },
  crm: {
    baseUrl: process.env.CRM_API_URL || '',
    apiKey: process.env.CRM_API_KEY || '',
  },
  llm: {
    apiKey: process.env.OPENAI_API_KEY || '',
    model: process.env.LLM_MODEL || 'gpt-4o-mini',
  },
  stt: {
    provider: process.env.STT_PROVIDER || 'mock',
    apiKey: process.env.OPENAI_API_KEY || '',
  },
  tts: {
    provider: process.env.TTS_PROVIDER || 'mock',
    apiKey: process.env.OPENAI_API_KEY || '',
    voice: process.env.TTS_VOICE || 'alloy',
    model: process.env.TTS_MODEL || 'gpt-4o-mini-tts',
  },
};

module.exports = config;
