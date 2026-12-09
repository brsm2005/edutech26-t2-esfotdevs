import type { UsageBalance } from '@domain/entities/UsagePlan'
import type { UsageRepository } from '@domain/repositories/UsageRepository'
import { supabase } from '@infrastructure/supabase/supabaseClient'

interface MiUso {
  horasGratisDiarias: number
  horasCompradas: number
  segundosUsadosHoy: number
  segundosGratisRestantes: number
  segundosPagadosRestantes: number
  segundosRestantes: number
  renuevaEn: string
  ultimoUso: string | null
}

export class SupabaseUsageRepository implements UsageRepository {
  async getUsageBalance(): Promise<UsageBalance | null> {
    const { data, error } = await supabase.rpc('mi_uso')
    if (error) throw new Error(error.message)
    if (!data) return null

    const uso = data as MiUso
    return {
      freeHoursPerDay: uso.horasGratisDiarias,
      purchasedHours: uso.horasCompradas,
      usedTodaySeconds: uso.segundosUsadosHoy,
      freeRemainingSeconds: uso.segundosGratisRestantes,
      paidRemainingSeconds: uso.segundosPagadosRestantes,
      remainingSeconds: uso.segundosRestantes,
      renewsAt: uso.renuevaEn,
      lastUsedAt: uso.ultimoUso,
    }
  }
}
