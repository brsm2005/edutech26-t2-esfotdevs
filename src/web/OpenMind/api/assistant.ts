import type { IncomingMessage, ServerResponse } from 'node:http'

interface HistoryTurn {
  rol?: unknown
  contenido?: unknown
}

interface IncomingNote {
  id?: unknown
  title?: unknown
  titulo?: unknown
  content?: unknown
  contenido?: unknown
  materia?: unknown
  tipo?: unknown
  fuente?: unknown
  conceptos?: unknown
  rutaVault?: unknown
  creadoEn?: unknown
  fecha?: unknown
}

interface AssistantRequestBody {
  mensaje?: unknown
  conversacion_id?: unknown
  historial?: unknown
  notas?: unknown
}

interface NormalizedNote {
  id: number
  titulo: string
  contenido: string
  materia: string | null
  tipo: string | null
  fuente: string | null
  fecha: string | null
  conceptos: string[]
  rutaVault: string | null
}

interface ModelOutput {
  respuesta: string
  respuesta_voz: string
  notas_usadas: number[]
}

type Env = Record<string, string | undefined>

const DEFAULT_SUPABASE_URL = 'https://sxiooanldoifxvdjddsy.supabase.co'
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_g1_BUZ22uYcfLiXlM0PTGA_UDaODBi6'
const MAX_MENSAJE = 2000
const MAX_NOTES = 6

const STOPWORDS = new Set([
  'de', 'la', 'el', 'en', 'y', 'a', 'los', 'las', 'del', 'un', 'una', 'que', 'por', 'con',
  'para', 'es', 'se', 'lo', 'al', 'como', 'mas', 'pero', 'sus', 'le', 'ya', 'o', 'fue',
  'ha', 'me', 'mi', 'mis', 'tu', 'tus', 'te', 'hola', 'cual', 'sobre', 'quiero',
])

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: IncomingMessage): Promise<AssistantRequestBody | null> {
  const maybeBody = (req as IncomingMessage & { body?: unknown }).body
  if (maybeBody !== undefined) {
    if (typeof maybeBody === 'string') {
      try { return JSON.parse(maybeBody) as AssistantRequestBody } catch { return null }
    }
    if (typeof maybeBody === 'object' && maybeBody !== null) {
      return maybeBody as AssistantRequestBody
    }
    return null
  }

  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return null
  try { return JSON.parse(raw) as AssistantRequestBody } catch { return null }
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
}

function normalizeNotes(rawList: unknown): NormalizedNote[] {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter((item): item is IncomingNote => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: typeof item.id === 'number' ? item.id : idx + 1,
      titulo: typeof item.title === 'string'
        ? item.title
        : typeof item.titulo === 'string'
          ? item.titulo
          : 'Sin título',
      contenido: typeof item.content === 'string'
        ? item.content
        : typeof item.contenido === 'string'
          ? item.contenido
          : '',
      materia: typeof item.materia === 'string' ? item.materia : null,
      tipo: typeof item.tipo === 'string' ? item.tipo : null,
      fuente: typeof item.fuente === 'string' ? item.fuente : null,
      fecha: typeof item.creadoEn === 'string'
        ? item.creadoEn
        : typeof item.fecha === 'string'
          ? item.fecha
          : null,
      conceptos: Array.isArray(item.conceptos)
        ? item.conceptos.filter((c): c is string => typeof c === 'string')
        : [],
      rutaVault: typeof item.rutaVault === 'string' ? item.rutaVault : null,
    }))
}

function selectRelevantNotes(notes: NormalizedNote[], query: string): NormalizedNote[] {
  if (notes.length <= MAX_NOTES) return notes
  const tokens = normalizeText(query)
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token))

  if (tokens.length === 0) return notes.slice(0, MAX_NOTES)

  const scored = notes.map((note, index) => {
    const haystack = normalizeText(
      `${note.titulo} ${note.materia ?? ''} ${note.conceptos.join(' ')} ${note.contenido}`,
    )
    let score = 0
    for (const token of tokens) {
      if (haystack.includes(token)) score += 1
      if (normalizeText(note.titulo).includes(token)) score += 3
      if (normalizeText(note.materia ?? '').includes(token)) score += 2
      if (note.conceptos.some((c) => normalizeText(c).includes(token))) score += 2
    }
    return { note, score, index }
  })

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index))
  return scored.slice(0, MAX_NOTES).map((entry) => entry.note)
}

function buildSystemPrompt(materias: string[]): string {
  const hoy = new Date().toLocaleDateString('es-EC', {
    timeZone: 'America/Guayaquil',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  return [
    'Eres el asistente de estudio por voz de OpenMind. Conversas con el estudiante en español de forma cercana, natural y fluida.',
    `Hoy es ${hoy}.`,
    `Materias / Temas en su memoria: ${materias.length ? materias.join(', ') : 'ninguno todavía'}.`,
    'CONVERSACIÓN NATURAL Y CONCISA: saluda, charla con calidez, ayuda a repasar y sigue el hilo de la conversación. Como conversan por voz, responde de forma directa y breve (2 a 3 oraciones cortas, salvo que pida una explicación detallada).',
    'LÍMITE DE CONOCIMIENTO: todo contenido académico (definiciones, conceptos, fórmulas, ejercicios o fechas) debe basarse EXCLUSIVAMENTE en las NOTAS entregadas. No inventes información externa.',
    'Si te pregunta por un tema académico que no está en sus notas, dilo con naturalidad ("eso todavía no está en tus memorias") y sugiérele guardarlo en OpenMind.',
    'Responde SIEMPRE con un objeto JSON válido con exactamente estas 3 claves: {"respuesta": string, "respuesta_voz": string (TODO el contenido completo de respuesta sin omitir oraciones, en texto plano sin Markdown, sin emojis ni símbolos, listo para leer en voz alta), "notas_usadas": number[] (números [n] de las notas usadas; [] si fue charla o saludo)}.',
  ].join('\n')
}

function toPlainSpeechText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseModelJson(rawText: string): ModelOutput {
  const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  try {
    const parsed = JSON.parse(cleaned) as Partial<ModelOutput>
    const respuesta = typeof parsed.respuesta === 'string' && parsed.respuesta.trim() ? parsed.respuesta.trim() : cleaned
    const plainFull = toPlainSpeechText(respuesta)
    const rawVoice =
      typeof parsed.respuesta_voz === 'string' && parsed.respuesta_voz.trim()
        ? toPlainSpeechText(parsed.respuesta_voz)
        : ''
    const respuestaVoz = rawVoice && rawVoice.length >= plainFull.length * 0.75 ? rawVoice : plainFull
    const notasUsadas = Array.isArray(parsed.notas_usadas)
      ? parsed.notas_usadas.filter((n): n is number => typeof n === 'number' && Number.isInteger(n))
      : []
    return { respuesta, respuesta_voz: respuestaVoz, notas_usadas: notasUsadas }
  } catch {
    return { respuesta: cleaned, respuesta_voz: toPlainSpeechText(cleaned), notas_usadas: [] }
  }
}

async function fetchMemoriesFromSupabase(authHeader: string, env: Env): Promise<NormalizedNote[]> {
  const baseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '')
  const apiKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY
  const res = await fetch(`${baseUrl}/rest/v1/rpc/mi_memoria`, {
    method: 'POST',
    headers: {
      apikey: apiKey,
      Authorization: authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  })
  if (res.status === 401 || res.status === 403) throw new Error('AUTH_INVALID')
  if (!res.ok) throw new Error(`No pudimos leer tus memorias (${res.status}).`)
  const data = (await res.json()) as { notes?: unknown }
  return normalizeNotes(data?.notes)
}

async function callOpenAiCompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: Array<{ rol: 'estudiante' | 'asistente'; contenido: string }>,
  userPrompt: string,
): Promise<ModelOutput> {
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((turn) => ({
      role: turn.rol === 'estudiante' ? 'user' : 'assistant',
      content: turn.contenido,
    })),
    { role: 'user', content: userPrompt },
  ]

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages,
    }),
  })

  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Error del proveedor LLM (${res.status}): ${detail.slice(0, 160)}`)
  }

  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
  return parseModelJson(data.choices?.[0]?.message?.content ?? '')
}

export async function handleAssistantRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Env = process.env,
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, { error: 'Usa POST.' })
    return
  }

  const groqKey = (env.GROQ_API_KEY ?? '').trim()
  const openAiKey = (env.OPENAI_API_KEY ?? '').trim()
  if (!groqKey && !openAiKey) {
    sendJson(res, 503, { error: 'Motor rápido no configurado.', fallback: true })
    return
  }

  const authHeader = req.headers.authorization ?? ''
  if (!authHeader.startsWith('Bearer ')) {
    sendJson(res, 401, { error: 'Inicia sesión en OpenMind para usar el asistente.' })
    return
  }

  const body = await readJsonBody(req)
  const mensaje = typeof body?.mensaje === 'string' ? body.mensaje.trim() : ''
  if (!mensaje) {
    sendJson(res, 400, { error: 'Falta el mensaje.' })
    return
  }
  if (mensaje.length > MAX_MENSAJE) {
    sendJson(res, 400, { error: `El mensaje pasa de ${MAX_MENSAJE} caracteres.` })
    return
  }

  const rawHistory = Array.isArray(body?.historial) ? (body.historial as HistoryTurn[]) : []
  const history = rawHistory
    .filter(
      (item): item is { rol: 'estudiante' | 'asistente'; contenido: string } =>
        (item?.rol === 'estudiante' || item?.rol === 'asistente') &&
        typeof item?.contenido === 'string' &&
        item.contenido.trim().length > 0,
    )
    .slice(-10)

  try {
    const providedNotes = normalizeNotes(body?.notas)
    const allNotes = providedNotes.length > 0
      ? providedNotes
      : await fetchMemoriesFromSupabase(authHeader, env)

    const materias = [...new Set(allNotes.map((n) => n.materia).filter((m): m is string => Boolean(m)))]
    const selectedNotes = selectRelevantNotes(allNotes, mensaje)

    const bloqueNotas = selectedNotes.length
      ? selectedNotes
          .map(
            (n, i) =>
              `[${i + 1}] (${n.materia ?? 'sin materia'} · ${n.tipo ?? 'nota'} · fuente: ${n.fuente ?? '?'})\n# ${n.titulo}\n${n.contenido}`,
          )
          .join('\n\n')
      : '(no hay notas guardadas todavía)'

    const systemPrompt = buildSystemPrompt(materias)
    const userPrompt = `NOTAS:\n${bloqueNotas}\n\nMENSAJE DEL ESTUDIANTE:\n${mensaje}`

    const salida = groqKey
      ? await callOpenAiCompatible(
          'https://api.groq.com/openai/v1',
          groqKey,
          (env.GROQ_MODEL ?? '').trim() || 'openai/gpt-oss-120b',
          systemPrompt,
          history,
          userPrompt,
        )
      : await callOpenAiCompatible(
          'https://api.openai.com/v1',
          openAiKey,
          (env.OPENAI_MODEL ?? '').trim() || 'gpt-4o-mini',
          systemPrompt,
          history,
          userPrompt,
        )

    const notasUsadas = salida.notas_usadas
      .map((index) => selectedNotes[index - 1])
      .filter((note): note is NormalizedNote => Boolean(note))
      .map((note) => ({
        id: note.id,
        titulo: note.titulo,
        materia: note.materia,
        tipo: note.tipo,
        fuente: note.fuente,
        ruta: note.rutaVault,
        fecha: note.fecha,
      }))

    const conversacionId =
      typeof body?.conversacion_id === 'string' && body.conversacion_id.trim()
        ? body.conversacion_id.trim()
        : `fast-${Date.now()}`

    sendJson(res, 200, {
      conversacion_id: conversacionId,
      respuesta: salida.respuesta,
      respuesta_voz: salida.respuesta_voz,
      notas_usadas: notasUsadas,
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error interno del asistente.'
    if (msg === 'AUTH_INVALID') {
      sendJson(res, 401, { error: 'Tu sesión expiró. Vuelve a iniciar sesión en OpenMind.' })
      return
    }
    sendJson(res, 502, { error: msg, fallback: true })
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleAssistantRequest(req, res, process.env)
}
