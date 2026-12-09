import type { PaymentConfigStatus, PaymentSessionResult } from '@domain/entities/Payment'
import type { PaidPlanId, PlanCheckout } from '@domain/entities/StoragePlan'
import { planById } from '@domain/entities/StoragePlan'
import type { PaymentGateway } from '@domain/repositories/PaymentGateway'
import { getStripeClientConfig } from '@infrastructure/stripe/stripeConfig'

interface CreateCheckoutResponse {
  sessionId?: string
  url?: string
  error?: string
}

interface SessionStatusResponse {
  sessionId?: string
  status?: string
  paymentStatus?: string
  amountCents?: number
  currency?: string
  plan?: PaidPlanId
  activatedPlan?: PaidPlanId
  validUntil?: string
  error?: string
}

const PAYMENT_QUERY_PARAMS = ['payment', 'session_id', 'reason', 'plan', 'amount'] as const

const isPaidPlan = (value: string | null): value is PaidPlanId => value === 'plus' || value === 'pro'

function parsePositiveInt(value: string | null): number | undefined {
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) return null
  try {
    return (await response.json()) as T
  } catch {
    return null
  }
}

export class StripePaymentGateway implements PaymentGateway {
  getConfigStatus(): PaymentConfigStatus {
    return getStripeClientConfig().status
  }

  hasCheckoutReturn(): boolean {
    return new URLSearchParams(window.location.search).has('payment')
  }

  async startCheckout({ plan, accessToken }: PlanCheckout): Promise<void> {
    const config = getStripeClientConfig()
    if (!config.status.configured) {
      throw new Error(
        `Faltan variables de entorno de Stripe: ${config.status.missingVariables.join(', ')}.`,
      )
    }

    const origin = window.location.origin
    const successUrl = `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}#precios`
    const cancelUrl = `${origin}/?payment=error&reason=cancelled&plan=${plan}&amount=${planById(plan).monthlyPriceUsd * 100}#precios`

    let response: Response
    try {
      response = await fetch(config.checkoutEndpoint, {
        method: 'POST',
        // El servidor toma el correo del token y fija el precio del plan; no confía en el navegador.
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ plan, successUrl, cancelUrl }),
      })
    } catch {
      throw new Error('No se pudo conectar con el servicio de pagos de Stripe. Inténtalo nuevamente.')
    }

    const data = await parseJsonSafe<CreateCheckoutResponse>(response)
    if (!response.ok) {
      throw new Error(data?.error ?? 'No pudimos crear la sesión de pago en Stripe.')
    }

    if (!data?.url || !data.url.startsWith('https://')) {
      throw new Error('Stripe no devolvió una URL válida para completar el pago.')
    }

    window.location.assign(data.url)
  }

  async resolveCheckoutReturn(): Promise<PaymentSessionResult | null> {
    const params = new URLSearchParams(window.location.search)
    const paymentState = params.get('payment')
    if (!paymentState) return null

    const config = getStripeClientConfig()

    if (paymentState === 'cancel' || paymentState === 'error') {
      const reason = params.get('reason')
      const cancelled = paymentState === 'cancel' || reason === 'cancelled'
      return {
        status: 'error',
        title: cancelled ? 'Pago cancelado' : 'No pudimos completar el pago',
        message: cancelled
          ? 'Cancelaste el proceso en Stripe. No se realizó ningún cobro.'
          : 'Ocurrió un problema al procesar tu pago en Stripe. Puedes intentarlo nuevamente.',
        amountCents: parsePositiveInt(params.get('amount')),
        currency: config.status.currency,
        plan: isPaidPlan(params.get('plan')) ? (params.get('plan') as PaidPlanId) : undefined,
      }
    }

    if (paymentState === 'success') {
      const sessionId = params.get('session_id')?.trim()
      if (!sessionId) {
        return {
          status: 'error',
          title: 'No pudimos verificar el pago',
          message: 'Stripe regresó sin identificador de sesión. Revisa tu pago o inténtalo nuevamente.',
        }
      }

      if (!config.checkoutEndpoint) {
        return {
          status: 'error',
          title: 'Configuración de Stripe incompleta',
          message: 'Falta definir VITE_STRIPE_CHECKOUT_URL para verificar el estado del pago.',
          sessionId,
        }
      }

      try {
        const separator = config.checkoutEndpoint.includes('?') ? '&' : '?'
        const verifyUrl = `${config.checkoutEndpoint}${separator}session_id=${encodeURIComponent(sessionId)}`
        const response = await fetch(verifyUrl)
        const data = await parseJsonSafe<SessionStatusResponse>(response)

        if (!response.ok || !data) {
          return {
            status: 'error',
            title: 'Error al confirmar el pago',
            message: data?.error ?? 'No pudimos validar la sesión con Stripe.',
            sessionId,
          }
        }

        const isPaid = data.paymentStatus === 'paid' || data.status === 'complete'
        if (!isPaid) {
          return {
            status: 'error',
            title: 'Pago pendiente o incompleto',
            message: 'Stripe indicó que el pago aún no se ha completado. No se ha confirmado ningún cargo.',
            sessionId: data.sessionId ?? sessionId,
            amountCents: data.amountCents,
            currency: (data.currency ?? config.currency).toUpperCase(),
            plan: data.plan,
          }
        }

        const nombre = data.activatedPlan ? planById(data.activatedPlan).name : null
        const hasta = data.validUntil ? new Date(data.validUntil).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' }) : null
        return {
          status: 'success',
          title: '¡Suscripción confirmada con Stripe!',
          message: nombre
            ? `Tu plan ${nombre} ya está activo${hasta ? ` hasta el ${hasta}` : ''}. Tienes más espacio y el asistente sin límite de mensajes.`
            : 'Stripe confirmó el pago, pero aún no pudimos activar tu plan. Escríbenos con el identificador de la sesión.',
          sessionId: data.sessionId ?? sessionId,
          amountCents: data.amountCents,
          currency: (data.currency ?? config.currency).toUpperCase(),
          plan: data.plan,
          activatedPlan: data.activatedPlan,
          validUntil: data.validUntil,
        }
      } catch {
        return {
          status: 'error',
          title: 'Error de conexión al verificar el pago',
          message: 'No pudimos consultar el estado de tu pago con Stripe. Intenta recargar la página.',
          sessionId,
        }
      }
    }

    return null
  }

  clearCheckoutReturn(): void {
    const url = new URL(window.location.href)
    let changed = false
    for (const key of PAYMENT_QUERY_PARAMS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key)
        changed = true
      }
    }
    if (changed) {
      const nextUrl = `${url.pathname}${url.search}${url.hash || '#precios'}`
      window.history.replaceState(null, '', nextUrl)
    }
  }
}
