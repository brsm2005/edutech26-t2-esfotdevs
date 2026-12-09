import type { TtsHealthStatus, TtsSynthesisOptions } from '@domain/entities/AssistantChat'
import type { TextToSpeechGateway } from '@domain/repositories/TextToSpeechGateway'

interface RawHealthPayload {
  online?: boolean
  model?: string
  voices?: unknown
}

const DEFAULT_ENDPOINT = '/api/tts'
const MAX_CACHE_ENTRIES = 30

export class ApiTextToSpeechGateway implements TextToSpeechGateway {
  private readonly endpoint: string
  private readonly cache = new Map<string, Blob>()

  constructor(endpoint = DEFAULT_ENDPOINT) {
    this.endpoint = endpoint
  }

  async checkHealth(): Promise<TtsHealthStatus> {
    try {
      const res = await fetch(this.endpoint, { method: 'GET' })
      const contentType = res.headers.get('content-type') ?? ''
      if (!res.ok || !contentType.includes('application/json')) {
        return { online: false, voices: [] }
      }
      const data = (await res.json()) as RawHealthPayload
      const voices = Array.isArray(data.voices)
        ? data.voices.filter((voice): voice is string => typeof voice === 'string' && voice.trim().length > 0)
        : []
      return {
        online: Boolean(data.online),
        model: typeof data.model === 'string' ? data.model : undefined,
        voices,
      }
    } catch {
      return { online: false, voices: [] }
    }
  }

  async synthesize(text: string, options: TtsSynthesisOptions = {}): Promise<Blob> {
    const voice = options.voice?.trim() || 'locutor'
    const nfeStep = options.nfeStep ?? 18
    const speed = options.speed ?? 1.0
    const cacheKey = `${voice}|${nfeStep}|${speed}|${text}`

    const cached = this.cache.get(cacheKey)
    if (cached) return cached

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: options.signal,
      body: JSON.stringify({
        text,
        voice,
        nfe_step: nfeStep,
        speed,
      }),
    })

    const contentType = res.headers.get('content-type') ?? ''
    if (!res.ok || !contentType.includes('audio/wav')) {
      const errData = (await res.json().catch(() => ({}))) as { error?: string }
      throw new Error(errData.error || 'El servidor de voz no está disponible en este momento.')
    }

    const blob = await res.blob()
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value
      if (oldestKey) this.cache.delete(oldestKey)
    }
    this.cache.set(cacheKey, blob)
    return blob
  }
}
