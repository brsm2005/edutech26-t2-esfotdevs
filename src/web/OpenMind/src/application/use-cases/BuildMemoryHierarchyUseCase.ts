import type { SubjectGroup, TopicCluster } from '@domain/entities/MemoryHierarchy'
import type { MemoryNote, NoteType } from '@domain/entities/MemoryNote'

const GENERALITY_RANK: Record<NoteType, number> = {
  resumen: 0,
  concepto: 1,
  duda: 2,
  ejercicio: 3,
  fecha: 4,
}

function normalizeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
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

function sortGeneralToSpecific(notes: MemoryNote[]): MemoryNote[] {
  return [...notes].sort((a, b) => {
    const rankDiff = GENERALITY_RANK[a.tipo] - GENERALITY_RANK[b.tipo]
    if (rankDiff !== 0) return rankDiff
    const conceptDiff = b.conceptos.length - a.conceptos.length
    if (conceptDiff !== 0) return conceptDiff
    return (Date.parse(b.creadoEn) || 0) - (Date.parse(a.creadoEn) || 0)
  })
}

function buildTopicsForSubject(subjectNotes: MemoryNote[]): TopicCluster[] {
  // Contar cuántas notas referencian cada concepto dentro de la materia
  const conceptFreq = new Map<string, { label: string; count: number }>()
  for (const note of subjectNotes) {
    const seenInNote = new Set<string>()
    for (const concept of note.conceptos) {
      const key = normalizeKey(concept)
      if (!key || seenInNote.has(key)) continue
      seenInNote.add(key)
      const prev = conceptFreq.get(key)
      conceptFreq.set(key, { label: prev?.label ?? concept.trim(), count: (prev?.count ?? 0) + 1 })
    }
    const titleKey = normalizeKey(note.title)
    if (titleKey && !seenInNote.has(titleKey)) {
      const prev = conceptFreq.get(titleKey)
      if (prev) prev.count += 1
    }
  }

  // Agrupar cada nota bajo su concepto más conectado (si al menos 2 notas lo comparten);
  // si es una nota independiente, forma su propio tema limpio.
  const clusterMap = new Map<string, { label: string; notes: MemoryNote[] }>()

  for (const note of subjectNotes) {
    let bestKey: string | null = null
    let bestScore = 1 // requiere >= 2 notas compartiendo el concepto para agrupar

    const titleKey = normalizeKey(note.title)
    const titleEntry = conceptFreq.get(titleKey)
    if (titleEntry && titleEntry.count > bestScore) {
      bestKey = titleKey
      bestScore = titleEntry.count
    }

    for (const concept of note.conceptos) {
      const key = normalizeKey(concept)
      const entry = conceptFreq.get(key)
      if (entry && entry.count > bestScore) {
        bestKey = key
        bestScore = entry.count
      }
    }

    const clusterKey = bestKey ?? `note-${note.id}`
    const clusterLabel = bestKey ? (conceptFreq.get(bestKey)?.label ?? note.title) : note.title
    const existing = clusterMap.get(clusterKey)
    if (existing) {
      existing.notes.push(note)
    } else {
      clusterMap.set(clusterKey, { label: clusterLabel, notes: [note] })
    }
  }

  const clusters: TopicCluster[] = []
  for (const [id, entry] of clusterMap.entries()) {
    const ordered = sortGeneralToSpecific(entry.notes)
    const primary = ordered[0]!
    const uniqueConcepts = new Map<string, string>()
    for (const note of ordered) {
      for (const concept of note.conceptos) {
        const key = normalizeKey(concept)
        if (key && key !== normalizeKey(entry.label) && !uniqueConcepts.has(key)) {
          uniqueConcepts.set(key, concept.trim())
        }
      }
    }

    clusters.push({
      id,
      title: entry.label,
      summary: cleanExcerpt(primary.content),
      primaryNote: primary,
      notes: ordered,
      concepts: [...uniqueConcepts.values()].slice(0, 4),
    })
  }

  return clusters.sort((a, b) => {
    if (b.notes.length !== a.notes.length) return b.notes.length - a.notes.length
    return (Date.parse(b.primaryNote.creadoEn) || 0) - (Date.parse(a.primaryNote.creadoEn) || 0)
  })
}

export class BuildMemoryHierarchyUseCase {
  buildSubjectDocument(subject: SubjectGroup): MemoryNote {
    const sections = subject.topics.map((topic) => {
      const notesBody = topic.notes
        .map((note) => `### ${note.title}\n${note.content.trim()}`)
        .join('\n\n')
      return topic.notes.length > 1 ? `## ${topic.title}\n\n${notesBody}` : notesBody
    })

    const latestNote = subject.topics[0]?.primaryNote
    return {
      id: -1,
      title: subject.materia,
      content: sections.join('\n\n'),
      materia: subject.materia,
      tipo: 'resumen',
      conceptos: subject.topConcepts,
      fuente: latestNote?.fuente ?? 'otra',
      rutaVault: `materias/${subject.id}/documento-general.md`,
      creadoEn: latestNote?.creadoEn ?? new Date().toISOString(),
    }
  }

  buildTopicDocument(subject: SubjectGroup, topic: TopicCluster): MemoryNote {
    if (topic.notes.length === 1) return topic.primaryNote

    const body = topic.notes
      .map((note) => `### ${note.title}\n${note.content.trim()}`)
      .join('\n\n')

    return {
      id: -2,
      title: topic.title,
      content: body,
      materia: subject.materia,
      tipo: topic.primaryNote.tipo,
      conceptos: topic.concepts,
      fuente: topic.primaryNote.fuente,
      rutaVault: `materias/${subject.id}/${topic.id}.md`,
      creadoEn: topic.primaryNote.creadoEn,
    }
  }

  execute(notes: readonly MemoryNote[]): readonly SubjectGroup[] {
    const bySubject = new Map<string, { label: string; notes: MemoryNote[] }>()

    for (const note of notes) {
      const label = note.materia?.trim() || 'General'
      const key = normalizeKey(label) || 'general'
      const group = bySubject.get(key)
      if (group) group.notes.push(note)
      else bySubject.set(key, { label, notes: [note] })
    }

    const groups: SubjectGroup[] = []

    for (const [id, entry] of bySubject.entries()) {
      const topics = buildTopicsForSubject(entry.notes)
      const conceptCounts = new Map<string, { label: string; count: number }>()
      const counts = { resumen: 0, concepto: 0, duda: 0, ejercicio: 0, fecha: 0 }

      for (const note of entry.notes) {
        counts[note.tipo] += 1
        for (const concept of note.conceptos) {
          const key = normalizeKey(concept)
          if (!key) continue
          const prev = conceptCounts.get(key)
          conceptCounts.set(key, { label: prev?.label ?? concept.trim(), count: (prev?.count ?? 0) + 1 })
        }
      }

      const topConcepts = [...conceptCounts.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 4)
        .map((item) => item.label)

      groups.push({
        id,
        materia: entry.label,
        totalNotes: entry.notes.length,
        topConcepts,
        topics,
        counts,
      })
    }

    return groups.sort((a, b) => b.totalNotes - a.totalNotes)
  }
}
