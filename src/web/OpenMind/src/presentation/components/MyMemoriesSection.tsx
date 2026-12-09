import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { AssistantChatUseCase } from '@application/use-cases/AssistantChatUseCase'
import type { BuildKnowledgeGraphUseCase } from '@application/use-cases/BuildKnowledgeGraphUseCase'
import type { BuildMemoryHierarchyUseCase } from '@application/use-cases/BuildMemoryHierarchyUseCase'
import type { GetStudentMemoryUseCase } from '@application/use-cases/GetStudentMemoryUseCase'
import type { SaveMemoryNoteUseCase } from '@application/use-cases/SaveMemoryNoteUseCase'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'
import type { SynthesizeSpeechUseCase } from '@application/use-cases/SynthesizeSpeechUseCase'
import type { TranscribeSpeechUseCase } from '@application/use-cases/TranscribeSpeechUseCase'
import type { AssistantUsedNote } from '@domain/entities/AssistantChat'
import type { MemoryNote } from '@domain/entities/MemoryNote'
import type { StudentMemory } from '@domain/entities/StudentMemory'
import AssistantSection from '@presentation/components/AssistantSection'
import GlowCard from '@presentation/components/GlowCard'
import MemoryDashboard from '@presentation/components/memory/MemoryDashboard'

interface MyMemoriesSectionProps {
  isActive: boolean
  getStudentMemoryUseCase: GetStudentMemoryUseCase
  saveMemoryNoteUseCase: SaveMemoryNoteUseCase
  studentSessionUseCase: StudentSessionUseCase
  buildKnowledgeGraphUseCase: BuildKnowledgeGraphUseCase
  buildMemoryHierarchyUseCase: BuildMemoryHierarchyUseCase
  assistantChatUseCase: AssistantChatUseCase
  synthesizeSpeechUseCase: SynthesizeSpeechUseCase
  transcribeSpeechUseCase: TranscribeSpeechUseCase
}

type Estado =
  | { tipo: 'revisando' }
  | { tipo: 'formulario'; error?: string }
  | { tipo: 'enlace'; email: string }
  | { tipo: 'cargando' }
  | { tipo: 'memoria'; memoria: StudentMemory }
  | { tipo: 'error'; mensaje: string }

function normalizeMatch(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function matchReferencedNoteIds(
  allNotes: readonly MemoryNote[],
  usedNotes: readonly AssistantUsedNote[],
): Set<number> {
  const matched = new Set<number>()
  for (const used of usedNotes) {
    const byId = used.id > 0 ? allNotes.find((n) => n.id === used.id) : undefined
    if (byId) {
      matched.add(byId.id)
      continue
    }
    const usedPath = normalizeMatch(used.ruta)
    const byPath = usedPath ? allNotes.find((n) => normalizeMatch(n.rutaVault) === usedPath) : undefined
    if (byPath) {
      matched.add(byPath.id)
      continue
    }
    const usedTitle = normalizeMatch(used.titulo)
    const byTitle = usedTitle ? allNotes.find((n) => normalizeMatch(n.title) === usedTitle) : undefined
    if (byTitle) {
      matched.add(byTitle.id)
    }
  }

  // Si ninguna nota coincidió exactamente pero el asistente mencionó una materia, enfocamos esa materia.
  if (matched.size === 0) {
    const usedMaterias = new Set(usedNotes.map((u) => normalizeMatch(u.materia)).filter(Boolean))
    for (const note of allNotes) {
      if (usedMaterias.has(normalizeMatch(note.materia))) {
        matched.add(note.id)
      }
    }
  }
  return matched
}

export default function MyMemoriesSection({
  isActive,
  getStudentMemoryUseCase,
  saveMemoryNoteUseCase,
  studentSessionUseCase,
  buildKnowledgeGraphUseCase,
  buildMemoryHierarchyUseCase,
  assistantChatUseCase,
  synthesizeSpeechUseCase,
  transcribeSpeechUseCase,
}: MyMemoriesSectionProps) {
  const inputId = useId()
  const [email, setEmail] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [estado, setEstado] = useState<Estado>({ tipo: 'revisando' })
  const [assistantFocus, setAssistantFocus] = useState<{ noteIds: ReadonlySet<number>; nonce: number } | null>(null)
  const focusTimerRef = useRef<number | null>(null)

  const clearFocusTimer = useCallback(() => {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current)
      focusTimerRef.current = null
    }
  }, [])

  useEffect(() => clearFocusTimer, [clearFocusTimer])

  const cargarMemoria = useCallback(async () => {
    setEstado({ tipo: 'cargando' })
    try {
      const memoria = await getStudentMemoryUseCase.execute()
      setEstado(memoria
        ? { tipo: 'memoria', memoria }
        : { tipo: 'error', mensaje: 'No pudimos identificar tu cuenta. Vuelve a ingresar con tu correo.' })
    } catch (error) {
      setEstado({ tipo: 'error', mensaje: error instanceof Error ? error.message : 'No pudimos cargar tus memorias.' })
    }
  }, [getStudentMemoryUseCase])

  useEffect(() => {
    let activo = true
    studentSessionUseCase.currentEmail().then((correo) => {
      if (!activo) return
      if (correo) void cargarMemoria()
      else setEstado({ tipo: 'formulario' })
    })
    const dejarDeEscuchar = studentSessionUseCase.watch((correo) => {
      if (!activo) return
      if (correo) void cargarMemoria()
      else setEstado({ tipo: 'formulario' })
    })
    return () => {
      activo = false
      dejarDeEscuchar()
    }
  }, [studentSessionUseCase, cargarMemoria])

  const volverAqui = () => `${window.location.origin}${window.location.pathname}#mis-memorias`

  async function handleGoogle() {
    setEnviando(true)
    try {
      await studentSessionUseCase.requestGoogle(volverAqui())
    } catch (error) {
      setEstado({ tipo: 'formulario', error: error instanceof Error ? error.message : 'No pudimos abrir Google.' })
      setEnviando(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setEnviando(true)
    try {
      await studentSessionUseCase.requestAccess(email, volverAqui())
      setEstado({ tipo: 'enlace', email: email.trim().toLowerCase() })
    } catch (error) {
      setEstado({ tipo: 'formulario', error: error instanceof Error ? error.message : 'No pudimos enviar el enlace.' })
    } finally {
      setEnviando(false)
    }
  }

  async function handleLogout() {
    await studentSessionUseCase.signOut()
    setEstado({ tipo: 'formulario' })
  }

  const refrescarMemoria = useCallback(async () => {
    try {
      const memoria = await getStudentMemoryUseCase.execute()
      if (memoria) setEstado({ tipo: 'memoria', memoria })
    } catch {
      // Mantiene la memoria ya cargada si falla el refresco silencioso.
    }
  }, [getStudentMemoryUseCase])

  const handleClearAssistantFocus = useCallback(() => {
    clearFocusTimer()
    setAssistantFocus(null)
  }, [clearFocusTimer])

  const handleAssistantNotesReferenced = useCallback(
    (usedNotes: readonly AssistantUsedNote[]) => {
      if (estado.tipo !== 'memoria') return
      const matched = matchReferencedNoteIds(estado.memoria.notes, usedNotes)
      if (matched.size === 0) return
      clearFocusTimer()
      setAssistantFocus((prev) => ({ noteIds: matched, nonce: (prev?.nonce ?? 0) + 1 }))
    },
    [clearFocusTimer, estado],
  )

  const handleAssistantSpeechFinished = useCallback(() => {
    clearFocusTimer()
    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null
      setAssistantFocus(null)
    }, 12_000)
  }, [clearFocusTimer])

  if (estado.tipo === 'memoria') {
    return (
      <MemoryDashboard
        isActive={isActive}
        memory={estado.memoria}
        buildKnowledgeGraphUseCase={buildKnowledgeGraphUseCase}
        buildMemoryHierarchyUseCase={buildMemoryHierarchyUseCase}
        saveMemoryNoteUseCase={saveMemoryNoteUseCase}
        onMemoryUpdated={refrescarMemoria}
        assistantFocus={assistantFocus}
        onClearAssistantFocus={handleClearAssistantFocus}
        assistantPanel={(
          <AssistantSection
            isActive={isActive}
            notes={estado.memoria.notes}
            assistantChatUseCase={assistantChatUseCase}
            synthesizeSpeechUseCase={synthesizeSpeechUseCase}
            transcribeSpeechUseCase={transcribeSpeechUseCase}
            onNotesReferenced={handleAssistantNotesReferenced}
            onSpeechFinished={handleAssistantSpeechFinished}
          />
        )}
      />
    )
  }

  return (
    <section className="section memories" id="mis-memorias">
      <div className="shell memories-shell">
        <div className="memories-heading">
          <h2>Mis <span>Memorias.</span></h2>
          <p>Ingresa con la cuenta que usas en OpenMind para consultar tus apuntes y materias / temas guardados.</p>
        </div>

        <GlowCard className="memories-card">
          {(estado.tipo === 'revisando' || estado.tipo === 'cargando') && (
            <div className="memories-confirmation" role="status" aria-live="polite">
              <h3>{estado.tipo === 'revisando' ? 'Revisando tu sesión…' : 'Cargando tus memorias…'}</h3>
              <p>Un momento, estamos trayendo tus notas.</p>
            </div>
          )}

          {estado.tipo === 'enlace' && (
            <div className="memories-confirmation" role="status" aria-live="polite">
              <span className="memories-badge">Enlace enviado</span>
              <h3>Revisa tu correo</h3>
              <p>
                Te enviamos un enlace de acceso a <strong>{estado.email}</strong>. Ábrelo en <strong>este mismo navegador</strong> y volverás aquí con tu sesión iniciada.
              </p>
              <div className="memories-actions">
                <button type="button" className="text-link" onClick={() => setEstado({ tipo: 'formulario' })}>
                  Usar otro correo <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          )}

          {estado.tipo === 'error' && (
            <div className="memories-confirmation" role="alert">
              <span className="memories-badge">Algo salió mal</span>
              <h3>No pudimos abrir tus memorias</h3>
              <p>{estado.mensaje}</p>
              <div className="memories-actions">
                <button type="button" className="button button-primary" onClick={() => void cargarMemoria()}>
                  Reintentar <span aria-hidden="true">→</span>
                </button>
                <button type="button" className="text-link" onClick={() => void handleLogout()}>
                  Ingresar con otro correo <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          )}

          {estado.tipo === 'formulario' && (
            <form className="memories-form" onSubmit={handleSubmit} noValidate>
              <h3>Ingresa a tu memoria</h3>
              <p className="memories-info">
                Usa la misma cuenta con la que conectaste OpenMind en tu IA.
              </p>
              <button type="button" className="memories-google" onClick={() => void handleGoogle()} disabled={enviando}>
                <svg aria-hidden="true" viewBox="0 0 48 48" width="18" height="18">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                Continuar con Google
              </button>
              <div className="memories-divider" aria-hidden="true"><span>o con un enlace a tu correo</span></div>
              <label className="memories-label" htmlFor={inputId}>
                Correo electrónico
              </label>
              <input
                id={inputId}
                className="memories-input"
                type="email"
                name="email"
                placeholder="tu@correo.com"
                autoComplete="email"
                required
                aria-invalid={Boolean(estado.error)}
                aria-describedby={estado.error ? `${inputId}-error` : undefined}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              {estado.error && <p id={`${inputId}-error`} className="memories-error" role="alert">{estado.error}</p>}
              <div className="memories-actions">
                <button type="submit" className="button button-primary" disabled={enviando}>
                  {enviando ? 'Enviando…' : 'Enviarme el enlace'} <span aria-hidden="true">→</span>
                </button>
              </div>
            </form>
          )}
        </GlowCard>
      </div>
    </section>
  )
}
