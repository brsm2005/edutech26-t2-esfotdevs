import type { PaidPlanId } from '@domain/entities/StoragePlan'
import type { AuthRepository } from '@domain/repositories/AuthRepository'
import type { PaymentGateway } from '@domain/repositories/PaymentGateway'

export class StartPlanCheckoutUseCase {
  private readonly paymentGateway: PaymentGateway
  private readonly authRepository: AuthRepository

  constructor(paymentGateway: PaymentGateway, authRepository: AuthRepository) {
    this.paymentGateway = paymentGateway
    this.authRepository = authRepository
  }

  async execute(plan: PaidPlanId): Promise<void> {
    const [email, accessToken] = await Promise.all([this.authRepository.getSessionEmail(), this.authRepository.getAccessToken()])
    if (!email || !accessToken) throw new Error('Inicia sesión para suscribirte: así sabemos a qué cuenta activar el plan.')
    await this.paymentGateway.startCheckout({ plan, email, accessToken })
  }
}
