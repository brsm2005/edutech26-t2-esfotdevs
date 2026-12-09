import { useCallback, useEffect, useState } from 'react'
import type { GetPlanStatusUseCase } from '@application/use-cases/GetPlanStatusUseCase'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import type { PlanStatus } from '@domain/entities/StoragePlan'
import { planById } from '@domain/entities/StoragePlan'

interface PlanStatusCardProps {
  getPlanStatusUseCase: GetPlanStatusUseCase
  studentSessionUseCase: StudentSessionUseCase
  compact?: boolean
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'plan'; estado: PlanStatus }
  | { tipo: 'error' }

function tamanoTexto(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

export default function PlanStatusCard({ getPlanStatusUseCase, studentSessionUseCase, compact = false }: PlanStatusCardProps) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })

  const cargar = useCallback(async (correo: string | null) => {
    if (!correo) return setEstado({ tipo: 'sin-sesion' })
    try {
      const actual = await getPlanStatusUseCase.execute()
      setEstado(actual ? { tipo: 'plan', estado: actual } : { tipo: 'sin-sesion' })
    } catch {
      setEstado({ tipo: 'error' })
    }
  }, [getPlanStatusUseCase])

  useEffect(() => {
    let activo = true
    studentSessionUseCase.currentEmail().then((correo) => { if (activo) void cargar(correo) })
    const dejarDeEscuchar = studentSessionUseCase.watch((correo) => { if (activo) void cargar(correo) })
    return () => {
      activo = false
      dejarDeEscuchar()
    }
  }, [studentSessionUseCase, cargar])

  if (estado.tipo === 'cargando') {
    return <div className="usage-card" role="status" aria-live="polite"><p className="usage-note">Revisando tu plan…</p></div>
  }

  if (estado.tipo === 'sin-sesion') {
    if (compact) return null
    return (
      <div className="usage-card">
        <p className="usage-title">Tu almacenamiento</p>
        <p className="usage-note">Ingresa en <a href="#mis-memorias">Mis memorias</a> para ver cuánto espacio usas.</p>
      </div>
    )
  }

  if (estado.tipo === 'error') {
    return <div className="usage-card"><p className="usage-note">No pudimos cargar tu plan.</p></div>
  }

  const { estado: plan } = estado
  const info = planById(plan.plan)
  const porcentaje = plan.limitBytes > 0 ? Math.min(100, (plan.usedBytes / plan.limitBytes) * 100) : 0
  const lleno = plan.usedBytes >= plan.limitBytes
  const sinMensajes = plan.chatDailyLimit !== null && plan.chatMessagesToday >= plan.chatDailyLimit
  const hasta = plan.validUntil
    ? new Date(plan.validUntil).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <div className="usage-card" data-agotado={lleno} data-compact={compact}>
      <div className="usage-head">
        <p className="usage-title">Plan {info.name}</p>
        <button type="button" className="usage-refresh" onClick={() => void studentSessionUseCase.currentEmail().then(cargar)}>Actualizar</button>
      </div>
      <p className="usage-remaining">
        Usas <strong>{tamanoTexto(plan.usedBytes)}</strong> de {info.storageLabel}
      </p>
      <div
        className="usage-bar"
        role="progressbar"
        aria-label="Almacenamiento usado"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(porcentaje)}
        aria-valuetext={`${tamanoTexto(plan.usedBytes)} de ${info.storageLabel}`}
      >
        <span style={{ width: `${Math.max(porcentaje, porcentaje > 0 ? 1 : 0)}%` }} />
      </div>
      <dl className="usage-detail">
        <div><dt>Espacio libre</dt><dd>{tamanoTexto(Math.max(0, plan.limitBytes - plan.usedBytes))}</dd></div>
        <div>
          <dt>Asistente hoy</dt>
          <dd>{plan.chatDailyLimit === null ? 'Sin límite' : `${plan.chatMessagesToday} de ${plan.chatDailyLimit} mensajes`}</dd>
        </div>
      </dl>
      {hasta && <p className="usage-note">Tu plan {info.name} está pagado hasta el {hasta} y se renueva cada mes.</p>}
      {lleno && (
        <p className="usage-note usage-alert">
          Tu memoria está llena: tus IAs ya no pueden guardar notas ni archivos nuevos. Lo que ya guardaste sigue disponible.
          {compact && <> <a href="#precios">Ampliar espacio</a></>}
        </p>
      )}
      {sinMensajes && !lleno && (
        <p className="usage-note usage-alert">
          Usaste los {plan.chatDailyLimit} mensajes gratis del asistente de hoy. Se renuevan a medianoche.
          {compact && <> <a href="#precios">Pasarme a Plus</a></>}
        </p>
      )}
      {!lleno && !sinMensajes && compact && plan.plan === 'gratis' && <p className="usage-note"><a href="#precios">Ampliar espacio</a></p>}
    </div>
  )
}
