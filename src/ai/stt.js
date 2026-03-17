class STTService {
  constructor({ provider, apiKey, logger }) {
    this.provider = provider;
    this.apiKey = apiKey;
    this.logger = logger;
  }

  async transcribe({ audioBuffer, hintText = '', mimeType = 'audio/wav' }) {
    if (hintText && hintText.trim()) {
      return hintText.trim();
    }

    if (!audioBuffer || !audioBuffer.length) {
      return '';
    }

    if (this.provider !== 'openai' || !this.apiKey) {
      return '';
    }

    try {
      const formData = new FormData();
      const blob = new Blob([audioBuffer], { type: mimeType });
      formData.append('file', blob, 'chunk.wav');
      formData.append('model', 'whisper-1');

      const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const body = await response.text();
        this.logger.error('stt_api_error', { status: response.status, body });
        return '';
      }

      const data = await response.json();
      return data?.text?.trim() || '';
    } catch (error) {
      this.logger.error('stt_exception', { message: error.message });
      return '';
    }
  }
}

module.exports = STTService;
