import type { UsageBalance } from '@domain/entities/UsagePlan'
import type { UsageRepository } from '@domain/repositories/UsageRepository'

export class GetUsageBalanceUseCase {
  private readonly usageRepository: UsageRepository

  constructor(usageRepository: UsageRepository) {
    this.usageRepository = usageRepository
  }

  execute(): Promise<UsageBalance | null> {
    return this.usageRepository.getUsageBalance()
  }
}
