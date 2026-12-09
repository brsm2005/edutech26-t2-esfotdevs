import type { PlanStatus } from '@domain/entities/StoragePlan'
import type { PlanRepository } from '@domain/repositories/PlanRepository'

export class GetPlanStatusUseCase {
  private readonly planRepository: PlanRepository

  constructor(planRepository: PlanRepository) {
    this.planRepository = planRepository
  }

  execute(): Promise<PlanStatus | null> {
    return this.planRepository.getPlanStatus()
  }
}
