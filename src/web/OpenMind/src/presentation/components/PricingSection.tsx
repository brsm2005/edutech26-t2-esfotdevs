import { useCallback, useEffect, useState } from 'react'
import type { GetPaymentGatewayStatusUseCase } from '@application/use-cases/GetPaymentGatewayStatusUseCase'
import type { GetPlanStatusUseCase } from '@application/use-cases/GetPlanStatusUseCase'
import type { ResolvePaymentReturnUseCase } from '@application/use-cases/ResolvePaymentReturnUseCase'
import type { StartPlanCheckoutUseCase } from '@application/use-cases/StartPlanCheckoutUseCase'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import type { PaymentSessionResult } from '@domain/entities/Payment'
import type { PaidPlanId, PlanId, StoragePlan } from '@domain/entities/StoragePlan'
import { PLAN_CURRENCY, STORAGE_PLANS, planById } from '@domain/entities/StoragePlan'
import GlowCard from '@presentation/components/GlowCard'
import PlanStatusCard from '@presentation/components/PlanStatusCard'
import StripePaymentScreen from '@presentation/components/StripePaymentScreen'

interface PricingSectionProps {
  startPlanCheckoutUseCase: StartPlanCheckoutUseCase
  getPaymentGatewayStatusUseCase: GetPaymentGatewayStatusUseCase
  resolvePaymentReturnUseCase: ResolvePaymentReturnUseCase
  getPlanStatusUseCase: GetPlanStatusUseCase
  studentSessionUseCase: StudentSessionUseCase
  onGoToMemories?: () => void
}

const dinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: PLAN_CURRENCY, minimumFractionDigits: 0 })
const GRATIS = planById('gratis')

export default function PricingSection({
  startPlanCheckoutUseCase,
  getPaymentGatewayStatusUseCase,
  resolvePaymentReturnUseCase,
  getPlanStatusUseCase,
  studentSessionUseCase,
  onGoToMemories,
}: PricingSectionProps) {
  const [checkoutPlan, setCheckoutPlan] = useState<StoragePlan | null>(null)
  const [paymentResult, setPaymentResult] = useState<PaymentSessionResult | null>(null)
  const [verifyingReturn, setVerifyingReturn] = useState(() => resolvePaymentReturnUseCase.hasPendingReturn())
  const [configStatus] = useState(() => getPaymentGatewayStatusUseCase.execute())
  const [correo, setCorreo] = useState<string | null | undefined>(undefined)
  const [planActual, setPlanActual] = useState<PlanId | null>(null)

  const cargarPlan = useCallback((actual: string | null) => {
    if (!actual) return setPlanActual(null)
    getPlanStatusUseCase.execute().then((estado) => setPlanActual(estado?.plan ?? null)).catch(() => setPlanActual(null))
  }, [getPlanStatusUseCase])

  useEffect(() => {
    let activo = true
    const actualizar = (actual: string | null) => {
      if (!activo) return
      setCorreo(actual)
      cargarPlan(actual)
    }
    studentSessionUseCase.currentEmail().then(actualizar)
    const dejarDeEscuchar = studentSessionUseCase.watch(actualizar)
    return () => {
      activo = false
      dejarDeEscuchar()
    }
  }, [studentSessionUseCase, cargarPlan])

  useEffect(() => {
    if (!verifyingReturn) return
    let active = true
    void resolvePaymentReturnUseCase.execute().then((result) => {
      if (!active) return
      if (result) setPaymentResult(result)
      setVerifyingReturn(false)
    })
    return () => {
      active = false
    }
  }, [resolvePaymentReturnUseCase, verifyingReturn])

  function elegir(plan: StoragePlan) {
    if (!correo) {
      onGoToMemories?.()
      return
    }
    if (plan.id === 'gratis') return
    setPaymentResult(null)
    setCheckoutPlan(plan)
  }

  function volverAPlanes() {
    resolvePaymentReturnUseCase.clear()
    setPaymentResult(null)
    setCheckoutPlan(null)
    cargarPlan(correo ?? null)
  }

  function reintentarPago() {
    resolvePaymentReturnUseCase.clear()
    const plan = paymentResult?.plan ?? (checkoutPlan?.id as PaidPlanId | undefined)
    setPaymentResult(null)
    setCheckoutPlan(plan ? planById(plan) : null)
  }

  if (verifyingReturn || paymentResult || checkoutPlan) {
    return (
      <StripePaymentScreen
        plan={checkoutPlan}
        configStatus={configStatus}
        result={paymentResult}
        verifying={verifyingReturn}
        startPlanCheckoutUseCase={startPlanCheckoutUseCase}
        onBack={volverAPlanes}
        onPaymentError={(errorResult) => setPaymentResult(errorResult)}
        onRetry={reintentarPago}
        onGoToMemories={onGoToMemories}
      />
    )
  }

  const textoBoton = (plan: StoragePlan) => {
    if (planActual === plan.id) return 'Tu plan actual'
    if (plan.id === 'gratis') return planActual ? 'Incluido' : 'Empieza gratis'
    if (correo === undefined) return 'Revisando tu sesión…'
    if (!correo) return 'Inicia sesión para suscribirte'
    return `Suscribirme por ${dinero.format(plan.monthlyPriceUsd)}/mes`
  }

  return (
    <section className="section pricing" id="precios">
      <div className="shell">
        <div className="pricing-head">
          <div className="pricing-intro">
            <h2>{GRATIS.storageLabel} gratis. <span>Más espacio cuando lo necesites.</span></h2>
            <p>
              Tu memoria empieza con {GRATIS.storageLabel} gratis, sin límite de tiempo, para todas tus IAs. Cuando tu material
              crezca, amplía el espacio con una suscripción mensual. El asistente con avatar tiene {GRATIS.dailyChatMessages} mensajes
              gratis al día y no tiene límite en los planes pagados.
            </p>
          </div>
          <PlanStatusCard getPlanStatusUseCase={getPlanStatusUseCase} studentSessionUseCase={studentSessionUseCase} />
        </div>

        <div className="plan-grid">
          {STORAGE_PLANS.map((plan) => {
            const actual = planActual === plan.id
            return (
              <GlowCard key={plan.id} className={`plan-card${plan.highlighted ? ' plan-card-highlighted' : ''}`}>
                <div className="plan-top">
                  <h3 className="plan-name">{plan.name}</h3>
                  {plan.highlighted && <span className="plan-badge">Recomendado</span>}
                  {actual && <span className="plan-badge plan-badge-current">Tu plan</span>}
                </div>
                <p className="plan-price">
                  {dinero.format(plan.monthlyPriceUsd)}<span>{plan.monthlyPriceUsd === 0 ? 'para siempre' : '/mes'}</span>
                </p>
                <p className="plan-storage">{plan.storageLabel} de memoria</p>
                <ul className="pricing-facts plan-features">
                  {plan.features.map((f) => <li key={f}>{f}</li>)}
                </ul>
                <button
                  type="button"
                  className={`button ${plan.highlighted && !actual ? 'button-primary' : 'button-secondary'} pricing-pay`}
                  disabled={actual || correo === undefined || (plan.id === 'gratis' && Boolean(correo))}
                  onClick={() => elegir(plan)}
                >
                  {textoBoton(plan)}
                </button>
              </GlowCard>
            )
          })}
        </div>

        <ul className="pricing-facts pricing-notes">
          <li>Tu memoria siempre es tuya: si dejas de pagar, conservas todo lo guardado; solo no puedes agregar más hasta liberar espacio o renovar.</li>
          <li>Cuenta el texto de tus notas y los archivos que subes (sílabos, PDFs, fotos de la pizarra).</li>
          <li>Conectar tus IAs (ChatGPT, Gemini, Claude, Grok) no tiene límite de tiempo en ningún plan.</li>
          <li>El pago y la renovación mensual se procesan con Stripe.</li>
        </ul>
      </div>
    </section>
  )
}
