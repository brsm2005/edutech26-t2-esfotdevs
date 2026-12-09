import type { IncomingMessage, ServerResponse } from 'node:http'

type Env = Record<string, string | undefined>

const MAX_AUDIO_BYTES = 15 * 1024 * 1024 // 15 MB
const STT_TIMEOUT_MS = 30_000

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function extensionFromMime(mimeType: string): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a'
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('wav')) return 'wav'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  return 'webm'
}

async function readAudioBuffer(req: IncomingMessage): Promise<Buffer> {
  const maybeBody = (req as IncomingMessage & { body?: unknown }).body
  if (Buffer.isBuffer(maybeBody)) return maybeBody
  if (maybeBody instanceof Uint8Array) return Buffer.from(maybeBody)

  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    total += buf.length
    if (total > MAX_AUDIO_BYTES) {
      throw new Error('AUDIO_TOO_LARGE')
    }
    chunks.push(buf)
  }
  return Buffer.concat(chunks)
}

function resolveProvider(env: Env): { url: string; apiKey: string; model: string } | null {
  const groqKey = (env.GROQ_API_KEY ?? '').trim()
  if (groqKey) {
    return {
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      apiKey: groqKey,
      model: (env.GROQ_STT_MODEL ?? '').trim() || 'whisper-large-v3-turbo',
    }
  }

  const openAiKey = (env.OPENAI_API_KEY ?? '').trim()
  if (openAiKey) {
    return {
      url: 'https://api.openai.com/v1/audio/transcriptions',
      apiKey: openAiKey,
      model: (env.OPENAI_STT_MODEL ?? '').trim() || 'whisper-1',
    }
  }

  return null
}

export async function handleSttRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Env = process.env,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, { error: 'Usa POST.' })
    return
  }

  const provider = resolveProvider(env)
  if (!provider) {
    sendJson(res, 503, {
      error: 'Falta GROQ_API_KEY (o OPENAI_API_KEY) en el archivo .env para transcribir voz.',
    })
    return
  }

  let audioBuffer: Buffer
  try {
    audioBuffer = await readAudioBuffer(req)
  } catch (err) {
    if (err instanceof Error && err.message === 'AUDIO_TOO_LARGE') {
      sendJson(res, 413, { error: 'El audio supera el tamaño máximo permitido (15 MB).' })
      return
    }
    sendJson(res, 400, { error: 'No se pudo leer el audio enviado.' })
    return
  }

  if (audioBuffer.length < 100) {
    sendJson(res, 400, { error: 'El audio está vacío o es demasiado corto.' })
    return
  }

  const rawContentType = String(req.headers['content-type'] ?? 'audio/webm').split(';')[0]?.trim() || 'audio/webm'
  const ext = extensionFromMime(rawContentType)
  const audioBytes = new Uint8Array(audioBuffer)

  const form = new FormData()
  form.append('file', new Blob([audioBytes], { type: rawContentType }), `audio.${ext}`)
  form.append('model', provider.model)
  form.append('language', 'es')
  form.append('response_format', 'json')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), STT_TIMEOUT_MS)

  try {
    const upstream = await fetch(provider.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: form,
      signal: controller.signal,
    })

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '')
      sendJson(res, 502, {
        error: `No se pudo transcribir el audio (${upstream.status}): ${detail.slice(0, 160)}`,
      })
      return
    }

    const data = (await upstream.json()) as { text?: string }
    const text = typeof data.text === 'string' ? data.text.trim() : ''
    sendJson(res, 200, { text })
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'AbortError'
    sendJson(res, isTimeout ? 504 : 502, {
      error: isTimeout
        ? 'Tiempo de espera agotado al transcribir tu voz.'
        : 'Error de conexión con el servicio de transcripción.',
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleSttRequest(req, res, process.env)
}
