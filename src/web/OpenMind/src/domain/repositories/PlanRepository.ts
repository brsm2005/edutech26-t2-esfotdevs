import type { UsageBalance } from '@domain/entities/UsagePlan'

export interface UsageRepository {
  getUsageBalance(): Promise<UsageBalance | null>
}
