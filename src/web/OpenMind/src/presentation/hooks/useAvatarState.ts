import { useCallback, useEffect, useState } from 'react'
import { resolveAvatarState, type AvatarState } from '@domain/entities/AssistantAvatar'

interface UseAvatarStateOptions {
  readonly isActive: boolean
  readonly isSpeaking: boolean
  readonly isListening: boolean
  readonly isThinking: boolean
  readonly sleepAfterMs?: number
}

export function useAvatarState({
  isActive,
  isSpeaking,
  isListening,
  isThinking,
  sleepAfterMs = 20_000,
}: UseAvatarStateOptions) {
  const [wakeToken, setWakeToken] = useState(0)
  const [sleepRecord, setSleepRecord] = useState<{ token: number; sleeping: boolean }>({
    token: -1,
    sleeping: false,
  })

  const busy = isSpeaking || isListening || isThinking

  useEffect(() => {
    if (!isActive || busy || sleepAfterMs <= 0) return
    const timer = window.setTimeout(() => {
      setSleepRecord({ token: wakeToken, sleeping: true })
    }, sleepAfterMs)
    return () => window.clearTimeout(timer)
  }, [isActive, busy, sleepAfterMs, wakeToken])

  const wakeUp = useCallback(() => {
    setWakeToken((prev) => prev + 1)
  }, [])

  const isSleeping = !busy && sleepRecord.sleeping && sleepRecord.token === wakeToken
  const avatarState: AvatarState = resolveAvatarState({
    isSpeaking,
    isListening,
    isThinking,
    isSleeping,
  })

  return { avatarState, wakeUp }
}
