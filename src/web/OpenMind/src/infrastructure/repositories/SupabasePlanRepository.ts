import type { PlanId, PlanStatus } from '@domain/entities/StoragePlan'
import type { PlanRepository } from '@domain/repositories/PlanRepository'
import { supabase } from '@infrastructure/supabase/supabaseClient'

interface MiPlan {
  plan: PlanId
  bytesUsados: number
  bytesLimite: number
  mensajesHoy: number
  mensajesDia: number | null
  vigenteHasta: string | null
  renuevaEn: string
}

export class SupabasePlanRepository implements PlanRepository {
  async getPlanStatus(): Promise<PlanStatus | null> {
    const { data, error } = await supabase.rpc('mi_plan')
    if (error) throw new Error(error.message)
    if (!data) return null

    const plan = data as MiPlan
    return {
      plan: plan.plan,
      usedBytes: Number(plan.bytesUsados),
      limitBytes: Number(plan.bytesLimite),
      chatMessagesToday: plan.mensajesHoy,
      chatDailyLimit: plan.mensajesDia,
      validUntil: plan.vigenteHasta,
      renewsAt: plan.renuevaEn,
    }
  }
}
