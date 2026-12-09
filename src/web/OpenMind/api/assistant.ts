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

// ---------- Plan y historial (igual que la Edge Function `asistente`) ----------
// El motor rápido también respeta el límite diario del plan Gratis y guarda cada intercambio
// en `conversaciones`/`mensajes`, que es lo que cuenta `estado_plan`.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface Db {
  baseUrl: string
  serviceKey: string
}

function serviceDb(env: Env): Db | null {
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
  if (!serviceKey) return null
  return { baseUrl: (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, ''), serviceKey }
}

async function dbFetch<T>(db: Db, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${db.baseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: db.serviceKey,
      Authorization: `Bearer ${db.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers as Record<string, string> | undefined),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 160)}`)
  return (text ? JSON.parse(text) : null) as T
}

async function emailDeSesion(authHeader: string, env: Env): Promise<string | null> {
  const baseUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '')
  const apiKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY
  const res = await fetch(`${baseUrl}/auth/v1/user`, { headers: { apikey: apiKey, Authorization: authHeader } })
  if (!res.ok) return null
  const user = (await res.json()) as { email?: unknown }
  return typeof user.email === 'string' ? user.email : null
}

interface EstadoPlan {
  mensajesHoy: number
  mensajesDia: number | null
}

async function limiteDeMensajes(db: Db, estudiante: string): Promise<string | null> {
  const estado = await dbFetch<EstadoPlan>(db, 'rpc/estado_plan', {
    method: 'POST',
    body: JSON.stringify({ p_estudiante: estudiante }),
  })
  if (estado.mensajesDia === null || estado.mensajesHoy < estado.mensajesDia) return null
  return `Usaste tus ${estado.mensajesDia} mensajes gratis de hoy con el asistente. Se renuevan a medianoche (hora de Ecuador), ` +
    'o puedes pasarte a Plus o Pro para conversar sin límite.'
}

async function abrirConversacion(db: Db, estudiante: string, id: unknown, mensaje: string): Promise<string> {
  // Ids que no son UUID (por ejemplo los antiguos "fast-…") abren una conversación nueva.
  if (typeof id === 'string' && UUID.test(id.trim())) {
    const filas = await dbFetch<Array<{ id: string }>>(
      db,
      `conversaciones?id=eq.${id.trim()}&estudiante=eq.${encodeURIComponent(estudiante)}&select=id`,
    )
    if (filas.length === 0) throw new HttpError(404, 'Esa conversación no existe o no es tuya.')
    return id.trim()
  }
  const [nueva] = await dbFetch<Array<{ id: string }>>(db, 'conversaciones', {
    method: 'POST',
    body: JSON.stringify({ estudiante, titulo: mensaje.slice(0, 60) }),
  })
  return nueva!.id
}

async function guardarIntercambio(
  db: Db,
  conversacionId: string,
  pregunta: string,
  respuesta: string,
  notasUsadas: unknown[],
): Promise<void> {
  await dbFetch(db, 'mensajes', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify([
      // Las dos filas deben tener las mismas columnas: PostgREST rechaza inserciones mixtas.
      { conversacion_id: conversacionId, rol: 'estudiante', contenido: pregunta, notas_usadas: [] },
      { conversacion_id: conversacionId, rol: 'asistente', contenido: respuesta, notas_usadas: notasUsadas },
    ]),
  })
  await dbFetch(db, `conversaciones?id=eq.${conversacionId}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ actualizado_en: new Date().toISOString() }),
  })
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
  // Sin la clave de servicio no se puede revisar el plan ni guardar el historial:
  // mejor dejar que responda la Edge Function, que sí lo hace.
  const db = serviceDb(env)
  if ((!groqKey && !openAiKey) || !db) {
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

  let conversacionId: string
  try {
    const email = await emailDeSesion(authHeader, env)
    if (!email) {
      sendJson(res, 401, { error: 'Tu sesión expiró. Vuelve a iniciar sesión en OpenMind.' })
      return
    }
    const estudiante = await dbFetch<string | null>(db, 'rpc/estudiante_de_email', {
      method: 'POST',
      body: JSON.stringify({ p_email: email }),
    })
    if (!estudiante) {
      sendJson(res, 403, { error: 'Tu cuenta no está activa.' })
      return
    }
    const limite = await limiteDeMensajes(db, estudiante)
    if (limite) {
      sendJson(res, 429, { error: limite, limite_mensajes: true })
      return
    }
    conversacionId = await abrirConversacion(db, estudiante, body?.conversacion_id, mensaje)
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message })
      return
    }
    // Si no se pudo revisar el plan, que responda la Edge Function (que también lo revisa).
    sendJson(res, 502, { error: 'No pudimos revisar tu plan.', fallback: true })
    return
  }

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

    await guardarIntercambio(db, conversacionId, mensaje, salida.respuesta, notasUsadas)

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
