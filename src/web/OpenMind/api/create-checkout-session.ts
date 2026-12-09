import type { IncomingMessage, ServerResponse } from 'node:http'

interface CreateCheckoutBody {
  plan?: unknown
  successUrl?: unknown
  cancelUrl?: unknown
}

interface StripeSubscription {
  id?: string
  status?: string
  current_period_end?: number
  items?: { data?: { current_period_end?: number }[] }
}

interface StripeSessionPayload {
  id?: string
  url?: string
  status?: string
  payment_status?: string
  amount_total?: number
  currency?: string
  metadata?: Record<string, string>
  subscription?: StripeSubscription | string | null
  error?: { message?: string }
}

const STRIPE_API_BASE = 'https://api.stripe.com/v1/checkout/sessions'
const VALID_SESSION_ID = /^cs_(test|live)_[a-zA-Z0-9]+$/

// Los precios los fija el servidor (igual que STORAGE_PLANS en la web): suscripcion mensual.
// El plan gratis (100 MB) no se vende; lo controla Supabase.
const PLANES: Record<string, { nombre: string; centavos: number; descripcion: string }> = {
  plus: { nombre: 'OpenMind Plus', centavos: 200, descripcion: '2 GB de memoria y asistente sin limite de mensajes. Se renueva cada mes.' },
  pro: { nombre: 'OpenMind Pro', centavos: 500, descripcion: '10 GB de memoria y asistente sin limite de mensajes. Se renueva cada mes.' },
}
const UN_MES_SEGUNDOS = 31 * 24 * 3600
const DEFAULT_SUPABASE_URL = 'https://sxiooanldoifxvdjddsy.supabase.co'
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_g1_BUZ22uYcfLiXlM0PTGA_UDaODBi6'

type Env = Record<string, string | undefined>

const supabaseUrl = (env: Env) => (env.SUPABASE_URL || env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '')

// Toma el correo del token de Supabase: nunca del cuerpo de la solicitud.
async function emailFromToken(req: IncomingMessage, env: Env): Promise<string | null> {
  const header = req.headers.authorization ?? ''
  if (!header.startsWith('Bearer ')) return null
  const res = await fetch(`${supabaseUrl(env)}/auth/v1/user`, {
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY, Authorization: header },
  })
  if (!res.ok) return null
  const user = (await res.json()) as { email?: string }
  return user.email?.trim().toLowerCase() || null
}

// Activa el plan pagado; activar_suscripcion es idempotente por id de sesion de Stripe.
async function activatePlan(env: Env, email: string, plan: string, sessionId: string, subscriptionId: string | null, validUntil: Date): Promise<boolean> {
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim()
  if (!serviceKey) return false
  const headers: Record<string, string> = { apikey: serviceKey, 'Content-Type': 'application/json' }
  if (serviceKey.startsWith('eyJ')) headers.Authorization = `Bearer ${serviceKey}`
  const res = await fetch(`${supabaseUrl(env)}/rest/v1/rpc/activar_suscripcion`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      p_email: email,
      p_plan: plan,
      p_referencia: sessionId,
      p_subscription: subscriptionId,
      p_vigente_hasta: validUntil.toISOString(),
    }),
  })
  return res.ok
}

// Fin del periodo pagado. En versiones nuevas de la API de Stripe esta en los items de la suscripcion.
function periodEnd(subscription: StripeSubscription | null): Date {
  const seconds = subscription?.current_period_end ?? subscription?.items?.data?.[0]?.current_period_end
  return new Date((seconds ?? Math.floor(Date.now() / 1000) + UN_MES_SEGUNDOS) * 1000)
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

async function readJsonBody(req: IncomingMessage): Promise<CreateCheckoutBody | null> {
  const maybeBody = (req as IncomingMessage & { body?: unknown }).body
  if (maybeBody !== undefined) {
    if (typeof maybeBody === 'string') {
      try {
        return JSON.parse(maybeBody) as CreateCheckoutBody
      } catch {
        return null
      }
    }
    if (typeof maybeBody === 'object' && maybeBody !== null) {
      return maybeBody as CreateCheckoutBody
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
    return JSON.parse(raw) as CreateCheckoutBody
  } catch {
    return null
  }
}

function resolveSecretKey(env: Record<string, string | undefined>): string | null {
  const secretKey = (env.STRIPE_SECRET_KEY ?? '').trim()
  if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('sk_live_')) {
    return null
  }
  return secretKey
}

async function handleGetSession(
  req: IncomingMessage,
  res: ServerResponse,
  secretKey: string,
  env: Env,
): Promise<void> {
  const requestUrl = new URL(req.url ?? '', 'http://localhost')
  const sessionId = requestUrl.searchParams.get('session_id')?.trim() ?? ''

  if (!VALID_SESSION_ID.test(sessionId)) {
    sendJson(res, 400, { error: 'Identificador de sesión de Stripe inválido.' })
    return
  }

  const stripeRes = await fetch(`${STRIPE_API_BASE}/${encodeURIComponent(sessionId)}?expand[]=subscription`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  })

  const data = (await stripeRes.json()) as StripeSessionPayload
  if (!stripeRes.ok) {
    sendJson(res, stripeRes.status, {
      error: data.error?.message ?? 'No pudimos consultar la sesión en Stripe.',
    })
    return
  }

  const plan = data.metadata?.plan ?? ''
  const email = data.metadata?.email
  const subscription = typeof data.subscription === 'object' ? data.subscription : null
  const paid = data.status === 'complete' && data.payment_status === 'paid'
  const validUntil = periodEnd(subscription)
  const activated = paid && email && data.id && plan in PLANES
    ? await activatePlan(env, email, plan, data.id, subscription?.id ?? (typeof data.subscription === 'string' ? data.subscription : null), validUntil)
    : false

  sendJson(res, 200, {
    activatedPlan: activated ? plan : undefined,
    plan: plan in PLANES ? plan : undefined,
    validUntil: activated ? validUntil.toISOString() : undefined,
    sessionId: data.id,
    status: data.status,
    paymentStatus: data.payment_status,
    amountCents: data.amount_total,
    currency: data.currency,
  })
}

async function handleCreateSession(
  req: IncomingMessage,
  res: ServerResponse,
  secretKey: string,
  env: Env,
): Promise<void> {
  const body = await readJsonBody(req)
  if (!body) {
    sendJson(res, 400, { error: 'Cuerpo de solicitud inválido.' })
    return
  }

  const email = await emailFromToken(req, env)
  if (!email) {
    sendJson(res, 401, { error: 'Inicia sesión en OpenMind para suscribirte.' })
    return
  }

  const plan = typeof body.plan === 'string' ? body.plan : ''
  const elegido = PLANES[plan]
  if (!elegido) {
    sendJson(res, 400, { error: 'Elige el plan Plus o Pro.' })
    return
  }

  if (!isValidHttpUrl(body.successUrl) || !isValidHttpUrl(body.cancelUrl)) {
    sendJson(res, 400, { error: 'Las URLs de retorno de Stripe no son válidas.' })
    return
  }

  const form = new URLSearchParams({
    mode: 'subscription',
    success_url: body.successUrl,
    cancel_url: body.cancelUrl,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(elegido.centavos),
    'line_items[0][price_data][recurring][interval]': 'month',
    'line_items[0][price_data][product_data][name]': elegido.nombre,
    'line_items[0][price_data][product_data][description]': elegido.descripcion,
    customer_email: email,
    'metadata[email]': email,
    'metadata[plan]': plan,
    'subscription_data[metadata][email]': email,
    'subscription_data[metadata][plan]': plan,
  })

  const stripeRes = await fetch(STRIPE_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  })

  const data = (await stripeRes.json()) as StripeSessionPayload
  if (!stripeRes.ok || !data.url) {
    sendJson(res, stripeRes.ok ? 502 : stripeRes.status, {
      error: data.error?.message ?? 'Stripe no pudo crear la sesión de pago.',
    })
    return
  }

  sendJson(res, 200, {
    sessionId: data.id,
    url: data.url,
  })
}

export async function handleStripeCheckoutRequest(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  const secretKey = resolveSecretKey(env)
  if (!secretKey) {
    sendJson(res, 500, {
      error: 'Falta configurar STRIPE_SECRET_KEY en las variables de entorno del servidor.',
    })
    return
  }

  try {
    if (req.method === 'POST') {
      await handleCreateSession(req, res, secretKey, env)
      return
    }
    if (req.method === 'GET') {
      await handleGetSession(req, res, secretKey, env)
      return
    }
    res.setHeader('Allow', 'GET, POST')
    sendJson(res, 405, { error: 'Método no permitido.' })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error interno al comunicarse con Stripe.'
    sendJson(res, 502, { error: message })
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await handleStripeCheckoutRequest(req, res, process.env)
}
