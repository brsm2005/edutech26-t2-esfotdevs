import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

interface TtsRequestBody {
  text?: unknown
  voice?: unknown
  nfe_step?: unknown
  speed?: unknown
}

type Env = Record<string, string | undefined>

const DEFAULT_TTS_API_URL = 'https://quintuple-dork-depravity.ngrok-free.dev'
const DEFAULT_VOICE = 'locutor'
const DEFAULT_NFE_STEP = 18
const DEFAULT_SPEED = 1.0
const MAX_TEXT_LENGTH = 2000
const HEALTH_TIMEOUT_MS = 10_000
const SYNTHESIS_TIMEOUT_MS = 60_000
const MAX_WAV_CACHE_ENTRIES = 40

const wavCache = new Map<string, Buffer>()

function buildCacheKey(text: string, voice: string, nfeStep: number, speed: number): string {
  return createHash('sha256')
    .update(`${voice}|${nfeStep}|${speed}|${text}`)
    .digest('hex')
}

function getCachedWav(key: string): Buffer | null {
  const hit = wavCache.get(key)
  if (!hit) return null
  // LRU: mover al final para mantener las frases frecuentes calientes.
  wavCache.delete(key)
  wavCache.set(key, hit)
  return hit
}

function setCachedWav(key: string, buffer: Buffer): void {
  if (wavCache.size >= MAX_WAV_CACHE_ENTRIES) {
    const oldest = wavCache.keys().next().value
    if (oldest) wavCache.delete(oldest)
  }
  wavCache.set(key, buffer)
}

function resolveTtsBaseUrl(env: Env): string {
  const configured = (env.TTS_API_URL ?? '').trim()
  return (configured || DEFAULT_TTS_API_URL).replace(/\/$/, '')
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: IncomingMessage): Promise<TtsRequestBody | null> {
  const maybeBody = (req as IncomingMessage & { body?: unknown }).body
  if (maybeBody !== undefined) {
    if (typeof maybeBody === 'string') {
      try {
        return JSON.parse(maybeBody) as TtsRequestBody
      } catch {
        return null
      }
    }
    if (typeof maybeBody === 'object' && maybeBody !== null) {
      return maybeBody as TtsRequestBody
    }
    return null
  }

  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  try {
    return JSON.parse(raw) as TtsRequestBody
  } catch {
    return null
  }
}

async function handleHealth(res: ServerResponse, baseUrl: string): Promise<void> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS)

  try {
    const upstream = await fetch(`${baseUrl}/health`, {
      headers: { 'ngrok-skip-browser-warning': 'true' },
      signal: controller.signal,
    })
    const contentType = upstream.headers.get('content-type') ?? ''
    if (!upstream.ok || !contentType.includes('application/json')) {
      sendJson(res, 503, { online: false })
      return
    }
    const data = (await upstream.json()) as Record<string, unknown>
    sendJson(res, 200, { online: true, ...data })
  } catch {
    sendJson(res, 503, { online: false })
  } finally {
    clearTimeout(timeout)
  }
}

async function handleSynthesize(req: IncomingMessage, res: ServerResponse, baseUrl: string): Promise<void> {
  const body = await readJsonBody(req)
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text) {
    sendJson(res, 400, { error: 'El campo text es obligatorio.' })
    return
  }
  if (text.length > MAX_TEXT_LENGTH) {
    sendJson(res, 400, { error: `El texto supera el límite de ${MAX_TEXT_LENGTH} caracteres.` })
    return
  }

  const voice = typeof body?.voice === 'string' && body.voice.trim() ? body.voice.trim() : DEFAULT_VOICE
  const rawSteps = typeof body?.nfe_step === 'number' && Number.isFinite(body.nfe_step) ? Math.round(body.nfe_step) : DEFAULT_NFE_STEP
  const nfeStep = Math.min(32, Math.max(12, rawSteps))
  const rawSpeed = typeof body?.speed === 'number' && Number.isFinite(body.speed) ? body.speed : DEFAULT_SPEED
  const speed = Math.min(1.15, Math.max(0.85, rawSpeed))

  const cacheKey = buildCacheKey(text, voice, nfeStep, speed)
  const cachedAudio = getCachedWav(cacheKey)
  if (cachedAudio) {
    res.statusCode = 200
    res.setHeader('Content-Type', 'audio/wav')
    res.setHeader('Content-Length', String(cachedAudio.length))
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.setHeader('X-TTS-Cache', 'HIT')
    res.end(cachedAudio)
    return
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), SYNTHESIS_TIMEOUT_MS)
  const onClientClose = () => controller.abort()
  req.on('close', onClientClose)

  try {
    const upstream = await fetch(`${baseUrl}/clone/tts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({ text, voice, nfe_step: nfeStep, speed }),
      signal: controller.signal,
    })

    const contentType = upstream.headers.get('content-type') ?? ''
    if (!upstream.ok || !contentType.includes('audio/wav')) {
      sendJson(res, 503, {
        error: 'El servidor de voz en Colab no está disponible en este momento.',
      })
      return
    }

    const audioBuffer = Buffer.from(await upstream.arrayBuffer())
    setCachedWav(cacheKey, audioBuffer)
    res.statusCode = 200
    res.setHeader('Content-Type', 'audio/wav')
    res.setHeader('Content-Length', String(audioBuffer.length))
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.setHeader('X-TTS-Cache', 'MISS')
    res.end(audioBuffer)
  } catch (err) {
    if (res.writableEnded || req.destroyed) return
    const isTimeout = err instanceof Error && err.name === 'AbortError'
    sendJson(res, isTimeout ? 504 : 502, {
      error: isTimeout
        ? 'Tiempo de espera agotado generando la voz.'
        : 'No pudimos conectar con el servidor de voz.',
    })
  } finally {
    req.off('close', onClientClose)
    clearTimeout(timeout)
  }
}

export async function handleTtsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Env = process.env,
): Promise<void> {
  const baseUrl = resolveTtsBaseUrl(env)

  if (req.method === 'GET') {
    await handleHealth(res, baseUrl)
    return
  }

  if (req.method === 'POST') {
    await handleSynthesize(req, res, baseUrl)
    return
  }

  res.setHeader('Allow', 'GET, POST')
  sendJson(res, 405, { error: 'Método no permitido.' })
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleTtsRequest(req, res, process.env)
}
