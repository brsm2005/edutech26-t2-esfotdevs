import { useCallback, useEffect, useState } from 'react'
import type { GetUsageBalanceUseCase } from '@application/use-cases/GetUsageBalanceUseCase'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import type { UsageBalance } from '@domain/entities/UsagePlan'

interface UsageBalanceCardProps {
  getUsageBalanceUseCase: GetUsageBalanceUseCase
  studentSessionUseCase: StudentSessionUseCase
  compact?: boolean
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'saldo'; saldo: UsageBalance }
  | { tipo: 'error' }

const tiempoTexto = (segundos: number) => {
  const horas = Math.floor(segundos / 3600)
  const minutos = Math.floor((segundos % 3600) / 60)
  if (horas === 0) return `${minutos} min`
  return minutos === 0 ? `${horas} h` : `${horas} h ${minutos} min`
}

export default function UsageBalanceCard({ getUsageBalanceUseCase, studentSessionUseCase, compact = false }: UsageBalanceCardProps) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })

  const cargar = useCallback(async (correo: string | null) => {
    if (!correo) return setEstado({ tipo: 'sin-sesion' })
    try {
      const saldo = await getUsageBalanceUseCase.execute()
      setEstado(saldo ? { tipo: 'saldo', saldo } : { tipo: 'sin-sesion' })
    } catch {
      setEstado({ tipo: 'error' })
    }
  }, [getUsageBalanceUseCase])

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
    return <div className="usage-card" role="status" aria-live="polite"><p className="usage-note">Revisando tu tiempo de uso…</p></div>
  }

  if (estado.tipo === 'sin-sesion') {
    if (compact) return null
    return (
      <div className="usage-card">
        <p className="usage-title">Tu tiempo de uso</p>
        <p className="usage-note">Ingresa en <a href="#mis-memorias">Mis memorias</a> para ver cuántas horas te quedan.</p>
      </div>
    )
  }

  if (estado.tipo === 'error') {
    return <div className="usage-card"><p className="usage-note">No pudimos cargar tu tiempo de uso.</p></div>
  }

  const { saldo } = estado
  const agotado = saldo.remainingSeconds <= 0
  const gratisDia = saldo.freeHoursPerDay * 3600
  const usadoGratis = Math.min(100, ((gratisDia - saldo.freeRemainingSeconds) / gratisDia) * 100)
  const renueva = new Date(saldo.renewsAt).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="usage-card" data-agotado={agotado} data-compact={compact}>
      <div className="usage-head">
        <p className="usage-title">Tu tiempo de uso hoy</p>
        <button type="button" className="usage-refresh" onClick={() => void studentSessionUseCase.currentEmail().then(cargar)}>Actualizar</button>
      </div>
      <p className="usage-remaining">
        {agotado ? 'Sin horas disponibles' : <>Te quedan <strong>{tiempoTexto(saldo.remainingSeconds)}</strong></>}
      </p>
      <div
        className="usage-bar"
        role="progressbar"
        aria-label="Horas gratis usadas hoy"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(usadoGratis)}
        aria-valuetext={`Te quedan ${tiempoTexto(saldo.freeRemainingSeconds)} gratis de ${saldo.freeHoursPerDay} h`}
      >
        <span style={{ width: `${usadoGratis}%` }} />
      </div>
      <dl className="usage-detail">
        <div><dt>Gratis hoy</dt><dd>{tiempoTexto(saldo.freeRemainingSeconds)} de {saldo.freeHoursPerDay} h</dd></div>
        <div><dt>Horas extra</dt><dd>{tiempoTexto(saldo.paidRemainingSeconds)}</dd></div>
      </dl>
      <p className="usage-note">A las {renueva} se renuevan las horas gratis. Las extra no vencen y se usan después de las gratis.</p>
      {agotado && (
        <p className="usage-note usage-alert">
          Tus IAs no pueden usar OpenMind hasta las {renueva} o hasta que compres horas extra. Tu memoria sigue guardada.
          {compact && <> <a href="#precios">Comprar horas</a></>}
        </p>
      )}
      {!agotado && compact && <p className="usage-note"><a href="#precios">Comprar horas extra</a></p>}
    </div>
  )
}
