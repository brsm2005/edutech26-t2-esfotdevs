import type { UsageQuote } from '@domain/entities/UsagePlan'
import type { AuthRepository } from '@domain/repositories/AuthRepository'
import type { PaymentGateway } from '@domain/repositories/PaymentGateway'

export class StartUsageCheckoutUseCase {
  private readonly paymentGateway: PaymentGateway
  private readonly authRepository: AuthRepository

  constructor(paymentGateway: PaymentGateway, authRepository: AuthRepository) {
    this.paymentGateway = paymentGateway
    this.authRepository = authRepository
  }

  async execute(quote: UsageQuote): Promise<void> {
    const [email, accessToken] = await Promise.all([this.authRepository.getSessionEmail(), this.authRepository.getAccessToken()])
    if (!email || !accessToken) throw new Error('Inicia sesión para comprar horas: así sabemos a qué cuenta acreditarlas.')
    if (quote.paidHours === 0) throw new Error('Elige al menos una hora extra para comprar.')
    await this.paymentGateway.startCheckout({ quote, email, accessToken })
  }
}
