import type { PaymentConfigStatus, PaymentSessionResult } from '@domain/entities/Payment'
import type { PlanCheckout } from '@domain/entities/StoragePlan'

export interface PaymentGateway {
  getConfigStatus(): PaymentConfigStatus
  hasCheckoutReturn(): boolean
  startCheckout(checkout: PlanCheckout): Promise<void>
  resolveCheckoutReturn(): Promise<PaymentSessionResult | null>
  clearCheckoutReturn(): void
}
