import type { MemoryNote } from '@domain/entities/MemoryNote'

export interface TopicCluster {
  readonly id: string
  readonly title: string
  readonly summary: string
  readonly primaryNote: MemoryNote
  readonly notes: readonly MemoryNote[]
  readonly concepts: readonly string[]
}

export interface SubjectGroup {
  readonly id: string
  readonly materia: string
  readonly totalNotes: number
  readonly topConcepts: readonly string[]
  readonly topics: readonly TopicCluster[]
  readonly counts: {
    readonly resumen: number
    readonly concepto: number
    readonly duda: number
    readonly ejercicio: number
    readonly fecha: number
  }
}
