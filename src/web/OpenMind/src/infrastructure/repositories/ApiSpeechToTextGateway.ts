import type { SpeechToTextGateway } from '@domain/repositories/SpeechToTextGateway'

const DEFAULT_ENDPOINT = '/api/stt'

export class ApiSpeechToTextGateway implements SpeechToTextGateway {
  private readonly endpoint: string

  constructor(endpoint = DEFAULT_ENDPOINT) {
    this.endpoint = endpoint
  }

  async transcribe(audio: Blob): Promise<string> {
    const mimeType = audio.type || 'audio/webm'
    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': mimeType,
      },
      body: audio,
    })

    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string }
    if (!res.ok) {
      throw new Error(data.error || 'No se pudo transcribir el audio.')
    }

    const text = typeof data.text === 'string' ? data.text.trim() : ''
    if (!text) {
      throw new Error('No se detectó voz clara en la grabación.')
    }
    return text
  }
}
