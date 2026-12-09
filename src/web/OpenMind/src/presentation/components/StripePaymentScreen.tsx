import { useState } from 'react'
import type { StartPlanCheckoutUseCase } from '@application/use-cases/StartPlanCheckoutUseCase'
import type { PaymentConfigStatus, PaymentSessionResult } from '@domain/entities/Payment'
import type { PaidPlanId, StoragePlan } from '@domain/entities/StoragePlan'
import { PLAN_CURRENCY, planById } from '@domain/entities/StoragePlan'
import GlowCard from '@presentation/components/GlowCard'

interface StripePaymentScreenProps {
  plan: StoragePlan | null
  configStatus: PaymentConfigStatus
  result: PaymentSessionResult | null
  verifying: boolean
  startPlanCheckoutUseCase: StartPlanCheckoutUseCase
  onBack: () => void
  onPaymentError: (result: PaymentSessionResult) => void
  onRetry: () => void
  onGoToMemories?: () => void
}

function formatMoney(amountUsd: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency }).format(amountUsd)
  } catch {
    return new Intl.NumberFormat('es-EC', { style: 'currency', currency: PLAN_CURRENCY }).format(amountUsd)
  }
}

export default function StripePaymentScreen({
  plan,
  configStatus,
  result,
  verifying,
  startPlanCheckoutUseCase,
  onBack,
  onPaymentError,
  onRetry,
  onGoToMemories,
}: StripePaymentScreenProps) {
  const [submitting, setSubmitting] = useState(false)
  const currency = configStatus.currency || PLAN_CURRENCY

  async function handlePayWithStripe() {
    if (!plan || plan.id === 'gratis' || submitting) return
    setSubmitting(true)
    try {
      await startPlanCheckoutUseCase.execute(plan.id as PaidPlanId)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No pudimos iniciar el pago con Stripe.'
      onPaymentError({
        status: 'error',
        title: 'No pudimos iniciar el pago',
        message,
        amountCents: plan.monthlyPriceUsd * 100,
        currency,
        plan: plan.id as PaidPlanId,
      })
      setSubmitting(false)
    }
  }

  if (verifying) {
    return (
      <section className="section pricing" id="precios">
        <div className="shell payment-shell">
          <GlowCard className="payment-card">
            <div className="payment-status-view" role="status" aria-live="polite">
              <span className="payment-spinner" aria-hidden="true" />
              <span className="payment-badge">Stripe Checkout</span>
              <h2>Verificando tu pago…</h2>
              <p>Estamos confirmando el estado de tu sesión directamente con Stripe.</p>
            </div>
          </GlowCard>
        </div>
      </section>
    )
  }

  if (result) {
    const isSuccess = result.status === 'success'
    const resultCurrency = result.currency || currency
    const formattedAmount = typeof result.amountCents === 'number'
      ? formatMoney(result.amountCents / 100, resultCurrency)
      : null

    return (
      <section className="section pricing" id="precios">
        <div className="shell payment-shell">
          <GlowCard className="payment-card">
            <div className="payment-status-view" role={isSuccess ? 'status' : 'alert'}>
              <span className={`payment-icon ${isSuccess ? 'payment-icon-success' : 'payment-icon-error'}`} aria-hidden="true">
                {isSuccess ? (
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                ) : (
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v4" />
                    <path d="M12 16h.01" />
                  </svg>
                )}
              </span>

              <span className={`payment-badge ${isSuccess ? 'payment-badge-success' : 'payment-badge-error'}`}>
                {isSuccess ? 'Stripe · Pago exitoso' : 'Stripe · Pago no completado'}
              </span>

              <h2>{result.title}</h2>
              <p className="payment-message">{result.message}</p>

              {(formattedAmount || result.plan || result.sessionId) && (
                <dl className="pricing-breakdown payment-receipt">
                  {formattedAmount && (
                    <div>
                      <dt>{isSuccess ? 'Pagado este mes' : 'Monto mensual'}</dt>
                      <dd>{formattedAmount} ({resultCurrency})</dd>
                    </div>
                  )}
                  {result.plan && (
                    <div>
                      <dt>Plan</dt>
                      <dd>{planById(result.plan).name} · {planById(result.plan).storageLabel}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Estado</dt>
                    <dd>{isSuccess ? 'Confirmado' : 'Sin cobro confirmado'}</dd>
                  </div>
                  {result.sessionId && (
                    <div>
                      <dt>Referencia Stripe</dt>
                      <dd><code className="payment-session-id">{result.sessionId}</code></dd>
                    </div>
                  )}
                </dl>
              )}

              <div className="payment-actions">
                {isSuccess ? (
                  <>
                    {onGoToMemories && (
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={() => {
                          onBack()
                          onGoToMemories()
                        }}
                      >
                        Ir a Mis Memorias <span aria-hidden="true">→</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className={`button ${onGoToMemories ? 'button-secondary' : 'button-primary'}`}
                      onClick={onBack}
                    >
                      Volver a precios
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" className="button button-primary" onClick={onRetry}>
                      Intentar nuevamente <span aria-hidden="true">→</span>
                    </button>
                    <button type="button" className="button button-secondary" onClick={onBack}>
                      Ver planes
                    </button>
                  </>
                )}
              </div>
            </div>
          </GlowCard>
        </div>
      </section>
    )
  }

  if (!plan || plan.id === 'gratis') return null

  const modeLabel = configStatus.mode === 'test'
    ? 'Stripe · Modo pruebas'
    : configStatus.mode === 'live'
      ? 'Stripe · Pago seguro'
      : 'Stripe · Sin configurar'

  return (
    <section className="section pricing" id="precios">
      <div className="shell payment-shell">
        <GlowCard className="payment-card">
          <div className="payment-checkout-view">
            <div className="payment-topbar">
              <button type="button" className="text-link payment-back" onClick={onBack} disabled={submitting}>
                <span aria-hidden="true">←</span> Ver planes
              </button>
              <span className={`payment-badge ${configStatus.configured ? '' : 'payment-badge-error'}`}>
                {modeLabel}
              </span>
            </div>

            <div className="payment-header">
              <h2>Pasarela de pago <span>Stripe.</span></h2>
              <p>
                Vas a suscribirte al plan {plan.name}. Al continuar, abrirás la página oficial de Stripe Checkout
                para completar el pago. Se renueva cada mes y puedes cancelarlo cuando quieras.
              </p>
            </div>

            <div className="payment-amount-box">
              <span className="pricing-label">Total mensual</span>
              <strong className="payment-amount-value">{formatMoney(plan.monthlyPriceUsd, currency)}</strong>
              <span className="payment-amount-meta">
                Plan {plan.name} · {plan.storageLabel} · Moneda {currency}
              </span>
            </div>

            <dl className="pricing-breakdown">
              <div>
                <dt>Memoria</dt>
                <dd>{plan.storageLabel}</dd>
              </div>
              <div>
                <dt>Asistente con avatar</dt>
                <dd>{plan.dailyChatMessages === null ? 'Sin límite' : `${plan.dailyChatMessages} mensajes al día`}</dd>
              </div>
              <div className="pricing-total">
                <dt>Total al mes ({currency})</dt>
                <dd>{formatMoney(plan.monthlyPriceUsd, currency)}</dd>
              </div>
            </dl>

            {!configStatus.configured && (
              <p className="pricing-error" role="alert">
                Configuración de Stripe incompleta. Verifica estas variables de entorno:{' '}
                <code>{configStatus.missingVariables.join(', ')}</code>.
              </p>
            )}

            <button
              type="button"
              className="button button-primary pricing-pay"
              disabled={!configStatus.configured || submitting}
              onClick={() => void handlePayWithStripe()}
            >
              {submitting
                ? 'Conectando con Stripe…'
                : `Suscribirme por ${formatMoney(plan.monthlyPriceUsd, currency)}/mes en Stripe`}
            </button>

            <p className="payment-footnote">
              Procesado por Stripe Checkout. OpenMind no almacena los datos de tu tarjeta.
            </p>
          </div>
        </GlowCard>
      </div>
    </section>
  )
}
