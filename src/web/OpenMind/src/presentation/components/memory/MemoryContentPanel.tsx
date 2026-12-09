import { useId, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { BuildMemoryHierarchyUseCase } from '@application/use-cases/BuildMemoryHierarchyUseCase'
import type { SaveMemoryNoteUseCase } from '@application/use-cases/SaveMemoryNoteUseCase'
import type { SubjectGroup, TopicCluster } from '@domain/entities/MemoryHierarchy'
import type { MemoryNote, NoteSource, NoteType } from '@domain/entities/MemoryNote'

interface MemoryContentPanelProps {
  notes: readonly MemoryNote[]
  buildMemoryHierarchyUseCase: BuildMemoryHierarchyUseCase
  saveMemoryNoteUseCase: SaveMemoryNoteUseCase
  onMemoryUpdated: () => Promise<void>
  selectedSubjectId: string | null
  selectedTopicId: string | null
  onSelectSubject: (subjectId: string | null) => void
  onSelectTopic: (topicId: string | null) => void
  onOpenDocument: (doc: MemoryNote) => void
}

const SOURCE_LABELS: Record<NoteSource, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  claude: 'Claude',
  archivo: 'Archivo',
  otra: 'Otra',
}

const NOTE_TYPE_OPTIONS: readonly { value: NoteType; label: string }[] = [
  { value: 'resumen', label: 'Resumen' },
  { value: 'concepto', label: 'Concepto' },
  { value: 'ejercicio', label: 'Ejercicio' },
  { value: 'duda', label: 'Duda' },
  { value: 'fecha', label: 'Fecha' },
]

function formatShortDate(iso: string): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short' }).format(parsed)
}

function cleanExcerpt(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatTypeBreakdown(counts: SubjectGroup['counts']): string {
  const parts: string[] = []
  if (counts.resumen > 0) parts.push(`${counts.resumen} ${counts.resumen === 1 ? 'resumen' : 'resúmenes'}`)
  if (counts.concepto > 0) parts.push(`${counts.concepto} ${counts.concepto === 1 ? 'concepto' : 'conceptos'}`)
  if (counts.ejercicio > 0) parts.push(`${counts.ejercicio} ${counts.ejercicio === 1 ? 'ejercicio' : 'ejercicios'}`)
  if (counts.duda > 0) parts.push(`${counts.duda} ${counts.duda === 1 ? 'duda' : 'dudas'}`)
  if (counts.fecha > 0) parts.push(`${counts.fecha} ${counts.fecha === 1 ? 'fecha' : 'fechas'}`)
  return parts.join(' · ')
}

function parseUploadedMarkdown(rawText: string, fileName: string): { title: string; body: string } {
  const withoutFrontmatter = rawText.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim()
  const headingMatch = withoutFrontmatter.match(/^#\s+(.+)$/m)
  const fallbackTitle = fileName.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' ').trim()
  const title = headingMatch?.[1]?.trim() || fallbackTitle
  const body = headingMatch ? withoutFrontmatter.replace(/^#\s+.+$/m, '').trim() : withoutFrontmatter
  return { title, body }
}

export default function MemoryContentPanel({
  notes,
  buildMemoryHierarchyUseCase,
  saveMemoryNoteUseCase,
  onMemoryUpdated,
  selectedSubjectId,
  selectedTopicId,
  onSelectSubject,
  onSelectTopic,
  onOpenDocument,
}: MemoryContentPanelProps) {
  const prefersReducedMotion = useReducedMotion()
  const materiasListId = useId()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [isAdding, setIsAdding] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [materia, setMateria] = useState('')
  const [tipo, setTipo] = useState<NoteType>('resumen')
  const [conceptosText, setConceptosText] = useState('')
  const [contenido, setContenido] = useState('')
  const [attachedFileName, setAttachedFileName] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const subjects = useMemo(
    () => buildMemoryHierarchyUseCase.execute(notes),
    [buildMemoryHierarchyUseCase, notes],
  )

  const existingMaterias = useMemo(
    () => subjects.map((subject) => subject.materia),
    [subjects],
  )

  const activeSubject: SubjectGroup | null = useMemo(
    () => (selectedSubjectId ? subjects.find((s) => s.id === selectedSubjectId) ?? null : null),
    [subjects, selectedSubjectId],
  )

  const activeTopic: TopicCluster | null = useMemo(
    () => (activeSubject && selectedTopicId ? activeSubject.topics.find((t) => t.id === selectedTopicId) ?? null : null),
    [activeSubject, selectedTopicId],
  )

  const transition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const }

  function goToRoot() {
    setIsAdding(false)
    onSelectSubject(null)
    onSelectTopic(null)
  }

  function goToSubject(subjectId: string) {
    setIsAdding(false)
    onSelectSubject(subjectId)
    onSelectTopic(null)
  }

  function openAddForm() {
    setFormError(null)
    setTitulo('')
    setMateria(activeSubject?.materia ?? '')
    setTipo('resumen')
    setConceptosText(activeTopic ? activeTopic.title : '')
    setContenido('')
    setAttachedFileName(null)
    setIsAdding(true)
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const text = await file.text()
      const parsed = parseUploadedMarkdown(text, file.name)
      setAttachedFileName(file.name)
      if (!titulo.trim() && parsed.title) {
        setTitulo(parsed.title)
      }
      setContenido(parsed.body || text.trim())
      setFormError(null)
    } catch {
      setFormError('No pudimos leer el archivo seleccionado.')
    }
  }

  async function handleSaveSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setFormError(null)
    setSaving(true)

    const cleanMateria = materia.trim()
    const isNewMateria = !existingMaterias.some(
      (existing) => existing.trim().toLowerCase() === cleanMateria.toLowerCase(),
    )
    const conceptos = conceptosText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    try {
      await saveMemoryNoteUseCase.execute({
        titulo,
        contenido,
        materia: cleanMateria,
        tipo,
        conceptos,
        materiaNueva: isNewMateria,
      })
      await onMemoryUpdated()
      setIsAdding(false)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'No pudimos guardar el contenido.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="memory-graph-stage memory-content-stage">
      <div className="memory-content-layout">
        <nav className="memory-hierarchy-nav" aria-label="Navegación de contenido">
          <div className="memory-hierarchy-crumbs">
            <button
              type="button"
              className={`memory-crumb-btn ${!activeSubject && !isAdding ? 'is-current' : ''}`}
              onClick={goToRoot}
            >
              Materias / Temas
            </button>

            {!isAdding && activeSubject && (
              <>
                <span className="memory-crumb-sep" aria-hidden="true">/</span>
                <button
                  type="button"
                  className={`memory-crumb-btn ${!activeTopic ? 'is-current' : ''}`}
                  onClick={() => goToSubject(activeSubject.id)}
                >
                  {activeSubject.materia}
                </button>
              </>
            )}

            {!isAdding && activeTopic && (
              <>
                <span className="memory-crumb-sep" aria-hidden="true">/</span>
                <span className="memory-crumb-btn is-current">{activeTopic.title}</span>
              </>
            )}

            {isAdding && (
              <>
                <span className="memory-crumb-sep" aria-hidden="true">/</span>
                <span className="memory-crumb-btn is-current">Agregar contenido</span>
              </>
            )}
          </div>

          <button
            type="button"
            className={`memory-add-btn ${isAdding ? 'is-active' : ''}`}
            onClick={() => (isAdding ? setIsAdding(false) : openAddForm())}
          >
            {isAdding ? '← Volver' : '+ Agregar contenido'}
          </button>
        </nav>

        <div className="memory-hierarchy-scroll">
          <AnimatePresence mode="wait">
            {isAdding ? (
              <motion.form
                key="level-add-form"
                className="memory-add-form"
                onSubmit={(event) => void handleSaveSubmit(event)}
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={transition}
              >
                <div className="memory-add-row">
                  <label className="memory-add-field">
                    <span>Nombre del nodo o tema</span>
                    <input
                      type="text"
                      required
                      placeholder="Ej. Principio abierto/cerrado (OCP)"
                      value={titulo}
                      disabled={saving}
                      onChange={(event) => setTitulo(event.target.value)}
                    />
                  </label>

                  <label className="memory-add-field">
                    <span>Materia / Tema (existente o nuevo)</span>
                    <input
                      type="text"
                      required
                      list={materiasListId}
                      placeholder="Ej. Programación"
                      value={materia}
                      disabled={saving}
                      onChange={(event) => setMateria(event.target.value)}
                    />
                    <datalist id={materiasListId}>
                      {existingMaterias.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </label>
                </div>

                <div className="memory-add-row">
                  <label className="memory-add-field">
                    <span>Tipo</span>
                    <select
                      value={tipo}
                      disabled={saving}
                      onChange={(event) => setTipo(event.target.value as NoteType)}
                    >
                      {NOTE_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="memory-add-field">
                    <span>Conceptos clave (opcional, máx. 4)</span>
                    <input
                      type="text"
                      placeholder="Ej. SOLID, Polimorfismo, Interfaces"
                      value={conceptosText}
                      disabled={saving}
                      onChange={(event) => setConceptosText(event.target.value)}
                    />
                  </label>
                </div>

                <div className="memory-add-md-bar">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".md,.markdown,.txt,text/markdown,text/plain"
                    className="memory-add-file-input"
                    onChange={(event) => void handleFileChange(event)}
                  />
                  <button
                    type="button"
                    className="memory-add-upload-btn"
                    disabled={saving}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Adjuntar archivo .md
                  </button>
                  <span className="memory-add-file-hint">
                    {attachedFileName
                      ? `Cargado: ${attachedFileName}`
                      : 'Opcional: sube un .md o escribe abajo el contenido inicial'}
                  </span>
                </div>

                <label className="memory-add-field memory-add-field-full">
                  <span>Contenido Markdown (opcional)</span>
                  <textarea
                    rows={6}
                    placeholder="Pega tus apuntes o el contenido del .md aquí. Si lo dejas vacío, se creará el nodo inicial para esa materia/tema."
                    value={contenido}
                    disabled={saving}
                    onChange={(event) => setContenido(event.target.value)}
                  />
                </label>

                {formError && (
                  <p className="memory-add-error" role="alert">{formError}</p>
                )}

                <div className="memory-add-actions">
                  <button
                    type="button"
                    className="memory-crumb-btn"
                    disabled={saving}
                    onClick={() => setIsAdding(false)}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="button button-primary memory-add-submit"
                    disabled={saving || !titulo.trim() || !materia.trim()}
                  >
                    {saving ? 'Guardando en OpenMind…' : 'Guardar en OpenMind'}
                  </button>
                </div>
              </motion.form>
            ) : notes.length === 0 ? (
              <motion.div
                key="level-empty"
                className="memory-content-placeholder"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={transition}
              >
                <h3>Aún no tienes notas guardadas</h3>
                <p>Pulsa «+ Agregar contenido» arriba para crear tu primera materia / tema o subir un archivo .md.</p>
              </motion.div>
            ) : !activeSubject ? (
              <motion.div
                key="level-subjects"
                className="memory-cards-grid"
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={transition}
              >
                {subjects.map((subject) => (
                  <div
                    key={subject.id}
                    className="memory-note-card memory-subject-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenDocument(buildMemoryHierarchyUseCase.buildSubjectDocument(subject))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onOpenDocument(buildMemoryHierarchyUseCase.buildSubjectDocument(subject))
                      }
                    }}
                  >
                    <div className="memory-note-card-top">
                      <span className="memory-level-badge">Materia / Tema</span>
                      <span className="memory-count-text">
                        {subject.totalNotes} {subject.totalNotes === 1 ? 'nota' : 'notas'}
                      </span>
                    </div>

                    <div className="memory-note-card-body">
                      <h3 className="memory-note-card-title memory-subject-title">{subject.materia}</h3>
                      <p className="memory-note-card-excerpt">{formatTypeBreakdown(subject.counts)}</p>
                    </div>

                    <div className="memory-note-card-footer">
                      <span className="memory-note-card-concepts-line">
                        {subject.topConcepts.slice(0, 2).map((concept) => `#${concept}`).join(' · ')}
                      </span>
                      {subject.topics.length > 0 && (
                        <button
                          type="button"
                          className="memory-drill-btn"
                          onClick={(event) => {
                            event.stopPropagation()
                            goToSubject(subject.id)
                          }}
                        >
                          <span>Más específico ({subject.topics.length})</span>
                          <span className="memory-drill-arrow" aria-hidden="true">→</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : !activeTopic ? (
              <motion.div
                key={`level-topics-${activeSubject.id}`}
                className="memory-cards-grid"
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={transition}
              >
                {activeSubject.topics.map((topic) => (
                  <div
                    key={topic.id}
                    className="memory-note-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpenDocument(buildMemoryHierarchyUseCase.buildTopicDocument(activeSubject, topic))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onOpenDocument(buildMemoryHierarchyUseCase.buildTopicDocument(activeSubject, topic))
                      }
                    }}
                  >
                    <div className="memory-note-card-top">
                      <span className={`memory-type-label is-type-${topic.primaryNote.tipo}`}>
                        <i className="memory-type-dot" aria-hidden="true" />
                        {topic.notes.length > 1 ? 'Tema general' : topic.primaryNote.tipo}
                      </span>
                      <span className="memory-count-text">
                        {topic.notes.length} {topic.notes.length === 1 ? 'nota' : 'conectadas'}
                      </span>
                    </div>

                    <div className="memory-note-card-body">
                      <h3 className="memory-note-card-title">{topic.title}</h3>
                      {topic.summary && <p className="memory-note-card-excerpt">{topic.summary}</p>}
                    </div>

                    <div className="memory-note-card-footer">
                      <span className="memory-note-card-concepts-line">
                        {topic.concepts.slice(0, 2).map((concept) => `#${concept}`).join(' · ')}
                      </span>
                      {topic.notes.length > 1 ? (
                        <button
                          type="button"
                          className="memory-drill-btn"
                          onClick={(event) => {
                            event.stopPropagation()
                            onSelectTopic(topic.id)
                          }}
                        >
                          <span>Más específico ({topic.notes.length})</span>
                          <span className="memory-drill-arrow" aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <span className="memory-drill-cta">
                          Abrir <span className="memory-drill-arrow" aria-hidden="true">→</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </motion.div>
            ) : (
              <motion.div
                key={`level-notes-${activeTopic.id}`}
                className="memory-cards-grid"
                initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -4 }}
                transition={transition}
              >
                {activeTopic.notes.map((note, index) => {
                  const excerpt = cleanExcerpt(note.content)
                  const shortDate = formatShortDate(note.creadoEn)
                  const isBase = index === 0

                  return (
                    <button
                      key={note.id}
                      type="button"
                      className={`memory-note-card ${isBase ? 'is-primary-note' : ''}`}
                      onClick={() => onOpenDocument(note)}
                    >
                      <div className="memory-note-card-top">
                        <span className={`memory-type-label is-type-${note.tipo}`}>
                          <i className="memory-type-dot" aria-hidden="true" />
                          {note.tipo}
                        </span>
                        <span className="memory-count-text">
                          {isBase ? 'Base' : shortDate}
                        </span>
                      </div>

                      <div className="memory-note-card-body">
                        <h3 className="memory-note-card-title">{note.title}</h3>
                        {excerpt && <p className="memory-note-card-excerpt">{excerpt}</p>}
                      </div>

                      <div className="memory-note-card-footer">
                        <span className="memory-note-card-concepts-line">
                          {note.conceptos.slice(0, 2).map((concept) => `#${concept}`).join(' · ')}
                        </span>
                        <span className="memory-note-card-meta">
                          {SOURCE_LABELS[note.fuente]}
                          {isBase && shortDate ? ` · ${shortDate}` : ''}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
