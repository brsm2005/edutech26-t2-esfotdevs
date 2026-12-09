import type { TtsHealthStatus, TtsSynthesisOptions } from '@domain/entities/AssistantChat'
import type { TextToSpeechGateway } from '@domain/repositories/TextToSpeechGateway'

const DEFAULT_MAX_CHUNK_CHARS = 165
const DEFAULT_MIN_CHUNK_CHARS = 60

function splitLongSentence(sentence: string, maxChars: number): string[] {
  if (sentence.length <= maxChars) return [sentence]
  const parts: string[] = []
  let remaining = sentence.trim()

  while (remaining.length > maxChars) {
    const slice = remaining.slice(0, maxChars)
    let cutIndex = Math.max(slice.lastIndexOf(', '), slice.lastIndexOf('; '), slice.lastIndexOf(': '))
    if (cutIndex < Math.floor(maxChars * 0.45)) {
      cutIndex = slice.lastIndexOf(' ')
    }
    if (cutIndex <= 0) cutIndex = maxChars
    else cutIndex += 1

    parts.push(remaining.slice(0, cutIndex).trim())
    remaining = remaining.slice(cutIndex).trim()
  }

  if (remaining) parts.push(remaining)
  return parts
}

export class SynthesizeSpeechUseCase {
  private readonly ttsGateway: TextToSpeechGateway

  constructor(ttsGateway: TextToSpeechGateway) {
    this.ttsGateway = ttsGateway
  }

  checkHealth(): Promise<TtsHealthStatus> {
    return this.ttsGateway.checkHealth()
  }

  /**
   * Divide una respuesta en bloques de ~150-170 caracteres respetando oraciones
   * y fusionando frases muy cortas (< 60 chars) con la siguiente para iniciar
   * la reproducción en ~2-3 s mientras se precarga el siguiente bloque.
   */
  splitIntoChunks(
    rawText: string,
    maxChars = DEFAULT_MAX_CHUNK_CHARS,
    minChunkChars = DEFAULT_MIN_CHUNK_CHARS,
  ): string[] {
    const clean = rawText.replace(/\s+/g, ' ').trim()
    if (!clean) return []
    if (clean.length <= maxChars) return [clean]

    const rawSentences = clean
      .split(/(?<=[.?!])\s+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .flatMap((s) => splitLongSentence(s, maxChars))

    const chunks: string[] = []
    let current = ''

    for (const sentence of rawSentences) {
      if (!current) {
        current = sentence
        continue
      }
      const candidate = `${current} ${sentence}`
      if (candidate.length <= maxChars || current.length < minChunkChars) {
        current = candidate
      } else {
        chunks.push(current)
        current = sentence
      }
    }

    if (current) {
      if (chunks.length > 0 && current.length < minChunkChars) {
        const last = chunks[chunks.length - 1]!
        if (last.length + 1 + current.length <= maxChars + 40) {
          chunks[chunks.length - 1] = `${last} ${current}`
        } else {
          chunks.push(current)
        }
      } else {
        chunks.push(current)
      }
    }

    return chunks
  }

  synthesize(rawText: string, options?: TtsSynthesisOptions): Promise<Blob> {
    const text = rawText.trim()
    if (!text) {
      return Promise.reject(new Error('No hay texto para reproducir.'))
    }
    return this.ttsGateway.synthesize(text, options)
  }
}
