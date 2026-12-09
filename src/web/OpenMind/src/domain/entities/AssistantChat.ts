export type AssistantMessageRole = 'estudiante' | 'asistente'

export interface AssistantUsedNote {
  readonly id: number
  readonly titulo: string
  readonly materia: string | null
  readonly tipo: string | null
  readonly fuente: string | null
  readonly ruta: string | null
  readonly fecha: string | null
}

export interface AssistantMessage {
  readonly id: string
  readonly rol: AssistantMessageRole
  readonly contenido: string
  readonly respuestaVoz?: string
  readonly notasUsadas: readonly AssistantUsedNote[]
  readonly creadoEn: string
}

export interface AssistantConversation {
  readonly id: string
  readonly titulo: string
  readonly creadoEn: string
  readonly actualizadoEn: string
}

export interface AssistantReply {
  readonly conversacionId: string
  readonly respuesta: string
  readonly respuestaVoz: string
  readonly notasUsadas: readonly AssistantUsedNote[]
}

export interface TtsHealthStatus {
  readonly online: boolean
  readonly model?: string
  readonly voices: readonly string[]
}

export interface TtsSynthesisOptions {
  readonly voice?: string
  readonly nfeStep?: number
  readonly speed?: number
  readonly signal?: AbortSignal
}

export const ASSISTANT_MAX_MESSAGE_LENGTH = 2000
