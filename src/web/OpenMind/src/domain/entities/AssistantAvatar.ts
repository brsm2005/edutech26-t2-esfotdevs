export type AvatarState = 'idle' | 'listening' | 'speaking' | 'sleeping'

export interface AvatarActivitySignals {
  readonly isSpeaking: boolean
  readonly isListening: boolean
  readonly isThinking: boolean
  readonly isSleeping: boolean
}

export function resolveAvatarState(signals: AvatarActivitySignals): AvatarState {
  if (signals.isSpeaking) return 'speaking'
  if (signals.isListening) return 'listening'
  if (signals.isThinking) return 'idle'
  if (signals.isSleeping) return 'sleeping'
  return 'idle'
}

export const AVATAR_STATUS_LABEL: Record<AvatarState, string> = {
  idle: 'Listo para ayudarte',
  listening: 'Escuchando…',
  speaking: 'Hablando…',
  sleeping: 'Descansando… (haz clic para despertar)',
}
