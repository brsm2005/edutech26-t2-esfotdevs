import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { BuildKnowledgeGraphUseCase } from '@application/use-cases/BuildKnowledgeGraphUseCase'
import type { BuildMemoryHierarchyUseCase } from '@application/use-cases/BuildMemoryHierarchyUseCase'
import type { SaveMemoryNoteUseCase } from '@application/use-cases/SaveMemoryNoteUseCase'
import type { MemoryNote } from '@domain/entities/MemoryNote'
import type { StudentMemory } from '@domain/entities/StudentMemory'
import KnowledgeGraph from '@presentation/components/memory/KnowledgeGraph'
import MemoryContentPanel from '@presentation/components/memory/MemoryContentPanel'
import NoteDocumentView from '@presentation/components/memory/NoteDocumentView'

interface MemoryDashboardProps {
  isActive: boolean
  memory: StudentMemory
  buildKnowledgeGraphUseCase: BuildKnowledgeGraphUseCase
  buildMemoryHierarchyUseCase: BuildMemoryHierarchyUseCase
  saveMemoryNoteUseCase: SaveMemoryNoteUseCase
  onMemoryUpdated: () => Promise<void>
  assistantFocus?: { noteIds: ReadonlySet<number>; nonce: number } | null
  onClearAssistantFocus?: () => void
  usageBalance?: ReactNode
  assistantPanel?: ReactNode
}

export default function MemoryDashboard({
  isActive,
  memory,
  buildKnowledgeGraphUseCase,
  buildMemoryHierarchyUseCase,
  saveMemoryNoteUseCase,
  onMemoryUpdated,
  assistantFocus,
  onClearAssistantFocus,
  usageBalance,
  assistantPanel,
}: MemoryDashboardProps) {
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(null)
  const [openedNote, setOpenedNote] = useState<MemoryNote | null>(null)
  const [showContentPanel, setShowContentPanel] = useState(false)
  const [contentSubjectId, setContentSubjectId] = useState<string | null>(null)
  const [contentTopicId, setContentTopicId] = useState<string | null>(null)
  const prefersReducedMotion = useReducedMotion()

  const scopedNotes = useMemo(() => {
    if (!selectedFolderPath) return memory.notes
    const prefix = `${selectedFolderPath}/`
    return memory.notes.filter((note) => note.rutaVault.startsWith(prefix))
  }, [memory.notes, selectedFolderPath])

  const graphData = useMemo(
    () => buildKnowledgeGraphUseCase.execute(scopedNotes),
    [buildKnowledgeGraphUseCase, scopedNotes],
  )

  const breadcrumbSegments = useMemo(() => {
    if (!selectedFolderPath) return []
    const parts = selectedFolderPath.split('/')
    return parts.map((part, index) => ({
      label: part.replace(/-/g, ' '),
      path: parts.slice(0, index + 1).join('/'),
    }))
  }, [selectedFolderPath])

  function openNoteById(noteId: number) {
    const found = memory.notes.find((note) => note.id === noteId) ?? null
    setOpenedNote(found)
  }

  function handleSelectFolder(path: string | null) {
    setSelectedFolderPath(path)
    setOpenedNote(null)
  }

  function handleSelectMateriaFromGraph(materia: string) {
    const sample = memory.notes.find((note) => note.materia === materia)
    if (!sample) return
    const idx = sample.rutaVault.lastIndexOf('/')
    if (idx > 0) {
      const folder = sample.rutaVault.slice(0, idx)
      setSelectedFolderPath((prev) => (prev === folder ? null : folder))
    }
  }

  function handleSelectConcept(concept: string) {
    const normalized = concept.trim().toLowerCase()
    const match = memory.notes.find((note) => note.title.toLowerCase() === normalized)
    if (match) {
      const idx = match.rutaVault.lastIndexOf('/')
      setSelectedFolderPath(idx > 0 ? match.rutaVault.slice(0, idx) : null)
      setOpenedNote(match)
      return
    }
    setOpenedNote(null)
  }

  const fadeTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }

  const contentToggleButton = (
    <button
      type="button"
      className="memory-content-toggle"
      aria-pressed={showContentPanel}
      onClick={() => {
        setOpenedNote(null)
        setShowContentPanel((prev) => !prev)
      }}
    >
      Contenido
    </button>
  )

  const isGraphVisible = isActive && !openedNote && !showContentPanel

  return (
    <section className="section memories-dashboard" id="mis-memorias">
      <div className="shell memory-dashboard-shell">
        {usageBalance}

        <div className={`memory-workspace ${assistantPanel ? 'memory-workspace-with-assistant' : 'memory-workspace-full'}`}>
          {assistantPanel && (
            <aside className="memory-assistant-pane" aria-label="Asistente con voz">
              {assistantPanel}
            </aside>
          )}

          <div className="memory-main-pane memory-pane-stack">
            <motion.div
              className={`memory-pane-layer ${!openedNote && !showContentPanel ? 'is-front' : 'is-hidden'}`}
              aria-hidden={Boolean(openedNote || showContentPanel)}
              initial={false}
              animate={{
                opacity: !openedNote && !showContentPanel ? 1 : 0,
                scale: !openedNote && !showContentPanel ? 1 : (prefersReducedMotion ? 1 : 0.99),
              }}
              transition={fadeTransition}
            >
              <KnowledgeGraph
                graph={graphData}
                highlightedNoteIds={assistantFocus?.noteIds ?? null}
                focusNonce={assistantFocus?.nonce ?? 0}
                onClearFocus={onClearAssistantFocus}
                isVisible={isGraphVisible}
                leftAction={contentToggleButton}
                breadcrumb={breadcrumbSegments.length > 0 ? (
                  <nav className="content-breadcrumb" aria-label="Ubicación actual">
                    <button type="button" onClick={() => handleSelectFolder(null)}>
                      Todas las notas
                    </button>
                    {breadcrumbSegments.map((segment) => (
                      <span key={segment.path} className="content-breadcrumb-item">
                        <span className="content-breadcrumb-sep" aria-hidden="true">/</span>
                        <button type="button" onClick={() => handleSelectFolder(segment.path)}>
                          {segment.label}
                        </button>
                      </span>
                    ))}
                  </nav>
                ) : undefined}
                onSelectNote={openNoteById}
                onSelectMateria={handleSelectMateriaFromGraph}
              />
            </motion.div>

            <AnimatePresence mode="wait">
              {openedNote ? (
                <motion.div
                  key={`note-${openedNote.id}-${openedNote.rutaVault}`}
                  className="memory-pane-overlay"
                  initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.99 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.99 }}
                  transition={fadeTransition}
                >
                  <NoteDocumentView
                    note={openedNote}
                    backLabel={showContentPanel ? '← Volver a Contenido' : '← Volver al grafo'}
                    onBackToGraph={() => setOpenedNote(null)}
                    onSelectConcept={handleSelectConcept}
                  />
                </motion.div>
              ) : showContentPanel ? (
                <motion.div
                  key="content-panel"
                  className="memory-pane-overlay memory-graph-card memory-graph-body"
                  initial={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.99 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 0.99 }}
                  transition={fadeTransition}
                >
                  <div className="memory-graph-topbar">
                    <div className="memory-graph-topbar-left">{contentToggleButton}</div>
                  </div>
                  <MemoryContentPanel
                    notes={memory.notes}
                    buildMemoryHierarchyUseCase={buildMemoryHierarchyUseCase}
                    saveMemoryNoteUseCase={saveMemoryNoteUseCase}
                    onMemoryUpdated={onMemoryUpdated}
                    selectedSubjectId={contentSubjectId}
                    selectedTopicId={contentTopicId}
                    onSelectSubject={setContentSubjectId}
                    onSelectTopic={setContentTopicId}
                    onOpenDocument={(doc) => setOpenedNote(doc)}
                  />
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  )
}
