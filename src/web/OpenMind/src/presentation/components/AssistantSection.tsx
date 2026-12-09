import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { AssistantChatUseCase } from '@application/use-cases/AssistantChatUseCase'
import type { SynthesizeSpeechUseCase } from '@application/use-cases/SynthesizeSpeechUseCase'
import type { TranscribeSpeechUseCase } from '@application/use-cases/TranscribeSpeechUseCase'
import { AVATAR_STATUS_LABEL } from '@domain/entities/AssistantAvatar'
import type { AssistantUsedNote, TtsHealthStatus } from '@domain/entities/AssistantChat'
import type { MemoryNote } from '@domain/entities/MemoryNote'
import type { AssistantHistoryTurn } from '@domain/repositories/AssistantRepository'
import { useAvatarState } from '@presentation/hooks/useAvatarState'
import './AssistantSection.css'

const OwlAvatar = lazy(() => import('@presentation/components/OwlAvatar'))

interface AssistantSectionProps {
  isActive: boolean
  notes: readonly MemoryNote[]
  assistantChatUseCase: AssistantChatUseCase
  synthesizeSpeechUseCase: SynthesizeSpeechUseCase
  transcribeSpeechUseCase: TranscribeSpeechUseCase
  onNotesReferenced?: (usedNotes: readonly AssistantUsedNote[]) => void
  onSpeechFinished?: () => void
}

type AudioPlaybackState = 'idle' | 'loading' | 'playing'
type MicState = 'idle' | 'recording' | 'transcribing'

function pickRecordingMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type))
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 10a7 7 0 0 0 14 0" />
      <line x1="12" y1="17" x2="12" y2="21" />
      <line x1="8" y1="21" x2="16" y2="21" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  )
}

export default function AssistantSection({
  isActive,
  notes,
  assistantChatUseCase,
  synthesizeSpeechUseCase,
  transcribeSpeechUseCase,
  onNotesReferenced,
  onSpeechFinished,
}: AssistantSectionProps) {
  const [conversationId, setConversationId] = useState<string | undefined>(undefined)
  const [thinking, setThinking] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [ttsHealth, setTtsHealth] = useState<TtsHealthStatus | null>(null)
  const [checkingTts, setCheckingTts] = useState(false)
  const [selectedVoice, setSelectedVoice] = useState('locutor')
  const [audioState, setAudioState] = useState<AudioPlaybackState>('idle')
  const [micState, setMicState] = useState<MicState>('idle')

  const historyRef = useRef<AssistantHistoryTurn[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const ttsAbortRef = useRef<AbortController | null>(null)
  const playbackRunIdRef = useRef(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const audioChunksRef = useRef<Blob[]>([])

  const { avatarState, wakeUp } = useAvatarState({
    isActive,
    isSpeaking: audioState === 'playing',
    isListening: micState === 'recording',
    isThinking: thinking || micState === 'transcribing' || audioState === 'loading',
  })

  const releaseMicStream = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop()
      }
      mediaStreamRef.current = null
    }
    mediaRecorderRef.current = null
    audioChunksRef.current = []
  }, [])

  const stopAudio = useCallback(() => {
    playbackRunIdRef.current += 1
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort()
      ttsAbortRef.current = null
    }
    if (audioRef.current) {
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    setAudioState('idle')
  }, [])

  useEffect(() => () => {
    stopAudio()
    releaseMicStream()
  }, [stopAudio, releaseMicStream])

  const checkTtsStatus = useCallback(async () => {
    setCheckingTts(true)
    const status = await synthesizeSpeechUseCase.checkHealth()
    setTtsHealth(status)
    if (status.voices.length > 0 && !status.voices.includes(selectedVoice)) {
      setSelectedVoice(status.voices[0] ?? 'locutor')
    }
    setCheckingTts(false)
  }, [synthesizeSpeechUseCase, selectedVoice])

  useEffect(() => {
    if (!isActive) return
    let active = true
    void synthesizeSpeechUseCase.checkHealth().then((status) => {
      if (!active) return
      setTtsHealth(status)
      if (status.voices.length > 0 && !status.voices.includes(selectedVoice)) {
        setSelectedVoice(status.voices[0] ?? 'locutor')
      }
    })
    return () => {
      active = false
    }
  }, [isActive, synthesizeSpeechUseCase, selectedVoice])

  const playWavBlob = useCallback((wavBlob: Blob, runId: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (playbackRunIdRef.current !== runId) {
        resolve()
        return
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current)
      }
      const objectUrl = URL.createObjectURL(wavBlob)
      audioUrlRef.current = objectUrl
      const audio = new Audio(objectUrl)
      audioRef.current = audio

      const cleanup = () => {
        audio.onended = null
        audio.onerror = null
        if (audioRef.current === audio) audioRef.current = null
        if (audioUrlRef.current === objectUrl) {
          URL.revokeObjectURL(objectUrl)
          audioUrlRef.current = null
        }
      }

      audio.onended = () => {
        cleanup()
        resolve()
      }
      audio.onerror = () => {
        cleanup()
        reject(new Error('No se pudo reproducir el audio generado.'))
      }

      void audio.play().catch((err) => {
        cleanup()
        reject(err instanceof Error ? err : new Error('No se pudo reproducir el audio.'))
      })
    })
  }, [])

  const speakResponse = useCallback(
    async (textToSpeak: string) => {
      stopAudio()
      const chunks = synthesizeSpeechUseCase.splitIntoChunks(textToSpeak)
      if (chunks.length === 0) return

      const controller = new AbortController()
      ttsAbortRef.current = controller
      const runId = playbackRunIdRef.current + 1
      playbackRunIdRef.current = runId

      setAudioState('loading')

      const requestChunk = (chunkText: string) =>
        synthesizeSpeechUseCase.synthesize(chunkText, {
          voice: selectedVoice,
          nfeStep: 18,
          speed: 1.0,
          signal: controller.signal,
        })

      try {
        let nextChunkPromise: Promise<Blob> | null = requestChunk(chunks[0]!)

        for (let i = 0; i < chunks.length; i += 1) {
          const wavBlob = await nextChunkPromise!
          if (playbackRunIdRef.current !== runId || controller.signal.aborted) return

          nextChunkPromise = i + 1 < chunks.length ? requestChunk(chunks[i + 1]!) : null

          setAudioState('playing')
          setTtsHealth((prev) => (prev ? { ...prev, online: true } : { online: true, voices: [selectedVoice] }))
          await playWavBlob(wavBlob, runId)
          if (playbackRunIdRef.current !== runId || controller.signal.aborted) return
        }

        if (playbackRunIdRef.current === runId) {
          ttsAbortRef.current = null
          setAudioState('idle')
          onSpeechFinished?.()
        }
      } catch (error) {
        if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
          return
        }
        if (playbackRunIdRef.current === runId) {
          stopAudio()
          setErrorMsg(error instanceof Error ? error.message : 'El servidor de voz no está disponible.')
          setTtsHealth((prev) => ({ online: false, voices: prev?.voices ?? [] }))
          onSpeechFinished?.()
        }
      }
    },
    [onSpeechFinished, playWavBlob, selectedVoice, stopAudio, synthesizeSpeechUseCase],
  )

  const sendVoiceTurn = useCallback(
    async (transcript: string) => {
      setErrorMsg(null)
      setThinking(true)
      const previousHistory = historyRef.current.slice(-10)

      try {
        const reply = await assistantChatUseCase.sendMessage(transcript, conversationId, {
          history: previousHistory,
          notes,
        })
        setConversationId(reply.conversacionId)
        const nextHistory: AssistantHistoryTurn[] = [
          ...previousHistory,
          { rol: 'estudiante', contenido: transcript },
          { rol: 'asistente', contenido: reply.respuesta },
        ]
        historyRef.current = nextHistory.slice(-10)
        if (reply.notasUsadas.length > 0) {
          onNotesReferenced?.(reply.notasUsadas)
        }
        setThinking(false)
        void speakResponse(reply.respuestaVoz || reply.respuesta)
      } catch (error) {
        setThinking(false)
        setErrorMsg(error instanceof Error ? error.message : 'El asistente no pudo responder.')
      }
    },
    [assistantChatUseCase, conversationId, notes, onNotesReferenced, speakResponse],
  )

  async function handlePrimaryButton() {
    wakeUp()

    if (micState === 'recording') {
      const recorder = mediaRecorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop()
      }
      return
    }

    if (audioState === 'playing' || audioState === 'loading') {
      stopAudio()
      onSpeechFinished?.()
      return
    }

    if (micState === 'transcribing' || thinking) return

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Tu navegador no soporta grabación de micrófono.')
      return
    }

    setErrorMsg(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      audioChunksRef.current = []

      const mimeType = pickRecordingMimeType()
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm'
        const audioBlob = new Blob(audioChunksRef.current, { type: finalMime })
        releaseMicStream()

        if (audioBlob.size < 100) {
          setMicState('idle')
          return
        }

        setMicState('transcribing')
        void transcribeSpeechUseCase
          .execute(audioBlob)
          .then((transcript) => {
            setMicState('idle')
            void sendVoiceTurn(transcript)
          })
          .catch((error) => {
            setMicState('idle')
            setErrorMsg(error instanceof Error ? error.message : 'No pudimos transcribir tu voz.')
          })
      }

      recorder.start()
      setMicState('recording')
    } catch {
      releaseMicStream()
      setMicState('idle')
      setErrorMsg('No pudimos acceder al micrófono. Revisa los permisos del navegador.')
    }
  }

  const showStopIcon = micState === 'recording' || audioState === 'playing' || audioState === 'loading'
  const isBusy = micState === 'transcribing' || thinking

  const statusText =
    micState === 'recording'
      ? 'Escuchando… pulsa detener'
      : micState === 'transcribing'
        ? 'Transcribiendo tu voz…'
        : thinking
          ? 'Consultando tus memorias…'
          : audioState === 'loading'
            ? 'Preparando voz…'
            : AVATAR_STATUS_LABEL[avatarState]

  const ttsStatusTitle = checkingTts
    ? 'Revisando estado del asistente…'
    : ttsHealth?.online
      ? 'Asistente activo (clic para verificar)'
      : 'Asistente inactivo (clic para verificar)'

  const statusDotClass = [
    'assistant-status-indicator',
    ttsHealth?.online === true ? 'is-online' : '',
    ttsHealth?.online === false ? 'is-offline' : '',
    checkingTts ? 'is-checking' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const fabClass = [
    'assistant-mic-fab',
    micState === 'recording' ? 'is-recording' : '',
    audioState === 'playing' || audioState === 'loading' ? 'is-speaking' : '',
    isBusy ? 'is-busy' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="assistant-panel-card">
      <button
        type="button"
        className={statusDotClass}
        onClick={() => void checkTtsStatus()}
        aria-label={ttsStatusTitle}
        title={ttsStatusTitle}
      />

      <div
        className={`assistant-stage-wrap is-${avatarState}`}
        role="button"
        tabIndex={0}
        aria-label={`Búho OpenMind: ${statusText}`}
        onClick={wakeUp}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            wakeUp()
          }
        }}
      >
        <div className="assistant-avatar-stage">
          {isActive && (
            <Suspense fallback={<div className="assistant-avatar-loading">Cargando búho…</div>}>
              <OwlAvatar state={avatarState} followCursor />
            </Suspense>
          )}
        </div>
      </div>

      <p className="assistant-status-text" role="status" aria-live="polite">
        {statusText}
      </p>

      <button
        type="button"
        className={fabClass}
        disabled={isBusy}
        onClick={() => void handlePrimaryButton()}
        aria-label={showStopIcon ? 'Detener' : 'Hablar por micrófono'}
        title={showStopIcon ? 'Detener' : 'Hablar por micrófono'}
      >
        {showStopIcon ? <StopIcon /> : <MicIcon />}
      </button>

      {errorMsg && (
        <p className="assistant-notice" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  )
}
