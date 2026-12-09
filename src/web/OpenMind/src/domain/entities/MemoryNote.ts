export type NoteType = 'concepto' | 'duda' | 'fecha' | 'ejercicio' | 'resumen'

export type NoteSource = 'chatgpt' | 'gemini' | 'claude' | 'archivo' | 'otra'

export interface MemoryNote {
  id: number
  title: string
  content: string
  materia: string
  tipo: NoteType
  conceptos: readonly string[]
  fuente: NoteSource
  rutaVault: string
  creadoEn: string
}

export interface CreateMemoryNoteInput {
  readonly titulo: string
  readonly contenido: string
  readonly materia: string
  readonly tipo: NoteType
  readonly conceptos: readonly string[]
  readonly materiaNueva: boolean
}
