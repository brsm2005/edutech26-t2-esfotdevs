import type { PlanStatus } from '@domain/entities/StoragePlan'

export interface PlanRepository {
  getPlanStatus(): Promise<PlanStatus | null>
}
