class TTSService {
  constructor({ provider, apiKey, model, voice, logger }) {
    this.provider = provider;
    this.apiKey = apiKey;
    this.model = model;
    this.voice = voice;
    this.logger = logger;
  }

  async synthesize(text) {
    const input = (text || '').trim();
    if (!input) {
      return Buffer.alloc(0);
    }

    if (this.provider !== 'openai' || !this.apiKey) {
      return Buffer.from(JSON.stringify({ mock_audio: input }), 'utf8');
    }

    try {
      const response = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          voice: this.voice,
          input,
          format: 'mp3',
        }),
      });

      if (!response.ok) {
        const body = await response.text();
        this.logger.error('tts_api_error', { status: response.status, body });
        return Buffer.from(JSON.stringify({ mock_audio: input }), 'utf8');
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      this.logger.error('tts_exception', { message: error.message });
      return Buffer.from(JSON.stringify({ mock_audio: input }), 'utf8');
    }
  }

  toBase64(buffer) {
    return buffer.toString('base64');
  }
}

module.exports = TTSService;
