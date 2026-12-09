export const USAGE_PLAN = {
  freeHoursPerDay: 3,
  pricePerHourUsd: 3,
  minHours: 1,
  maxHours: 40,
  currency: 'USD',
} as const

export interface UsageQuote {
  hours: number
  freeHours: number
  paidHours: number
  pricePerHourUsd: number
  totalUsd: number
  totalCents: number
}

// Lo que recibe la pasarela: el backend de Stripe debe validar accessToken
// y tomar el correo del token, nunca de este objeto.
export interface UsageCheckout {
  quote: UsageQuote
  email: string
  accessToken: string
}

// 3 horas gratis cada día (no se acumulan) + horas compradas que no vencen.
export interface UsageBalance {
  freeHoursPerDay: number
  purchasedHours: number
  usedTodaySeconds: number
  freeRemainingSeconds: number
  paidRemainingSeconds: number
  remainingSeconds: number
  renewsAt: string
  lastUsedAt: string | null
}
