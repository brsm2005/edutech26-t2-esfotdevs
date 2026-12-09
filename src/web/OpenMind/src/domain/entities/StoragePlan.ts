// Modelo de negocio por almacenamiento: un espacio gratis fijo que se amplia con una suscripcion.
// Los limites reales los aplica Supabase (plan_limites); el precio lo fija el endpoint de Stripe.

export type PlanId = 'gratis' | 'plus' | 'pro'
export type PaidPlanId = Exclude<PlanId, 'gratis'>

export interface StoragePlan {
  id: PlanId
  name: string
  monthlyPriceUsd: number
  storageBytes: number
  storageLabel: string
  /** Mensajes al asistente por dia; null = sin limite. */
  dailyChatMessages: number | null
  features: readonly string[]
  highlighted?: boolean
}

const MB = 1024 * 1024
const GB = 1024 * MB

export const PLAN_CURRENCY = 'USD'

export const STORAGE_PLANS: readonly StoragePlan[] = [
  {
    id: 'gratis',
    name: 'Gratis',
    monthlyPriceUsd: 0,
    storageBytes: 100 * MB,
    storageLabel: '100 MB',
    dailyChatMessages: 20,
    features: [
      '100 MB para tus notas, sílabos, PDFs y fotos',
      'Conecta ChatGPT, Gemini, Claude y Grok sin límite de tiempo',
      'Asistente con avatar: 20 mensajes al día',
      'Grafo de conocimiento y vault de Obsidian',
    ],
  },
  {
    id: 'plus',
    name: 'Plus',
    monthlyPriceUsd: 2,
    storageBytes: 2 * GB,
    storageLabel: '2 GB',
    dailyChatMessages: null,
    highlighted: true,
    features: [
      '2 GB: todo un semestre de material',
      'Asistente con avatar sin límite de mensajes',
      'Todo lo del plan Gratis',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPriceUsd: 5,
    storageBytes: 10 * GB,
    storageLabel: '10 GB',
    dailyChatMessages: null,
    features: [
      '10 GB para toda la carrera',
      'Asistente con avatar sin límite de mensajes',
      'Todo lo del plan Plus',
    ],
  },
]

export const planById = (id: PlanId): StoragePlan => STORAGE_PLANS.find((p) => p.id === id) ?? STORAGE_PLANS[0]!

export interface PlanStatus {
  plan: PlanId
  usedBytes: number
  limitBytes: number
  chatMessagesToday: number
  /** null = sin limite. */
  chatDailyLimit: number | null
  /** Fin del periodo pagado; null en el plan gratis. */
  validUntil: string | null
  /** Cuando se renuevan los mensajes gratis del asistente. */
  renewsAt: string
}

// Lo que recibe la pasarela: el backend de Stripe valida accessToken
// y toma el correo del token, nunca de este objeto.
export interface PlanCheckout {
  plan: PaidPlanId
  email: string
  accessToken: string
}
