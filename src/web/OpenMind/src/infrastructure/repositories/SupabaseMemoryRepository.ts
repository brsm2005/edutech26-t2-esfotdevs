import type { MemoryNote, NoteSource, NoteType } from '@domain/entities/MemoryNote'
import type { StudentMemory } from '@domain/entities/StudentMemory'
import type { MemoryRepository } from '@domain/repositories/MemoryRepository'
import { supabase } from '@infrastructure/supabase/supabaseClient'

interface MiMemoria {
  profile: { email: string; estudiante: string; vault: string | null; creadoEn: string }
  notes: Array<Omit<MemoryNote, 'tipo' | 'fuente' | 'conceptos'> & { tipo: string | null; fuente: string | null; conceptos: string[] | null }>
}

const TIPOS: readonly NoteType[] = ['concepto', 'duda', 'fecha', 'ejercicio', 'resumen']
const FUENTES: readonly NoteSource[] = ['chatgpt', 'gemini', 'claude', 'archivo', 'otra']

/**
 * Une dos fragmentos consecutivos producidos por el text splitter de n8n
 * eliminando el solapamiento (overlap) entre el final de `base` y el inicio de `next`.
 */
function stitchWithOverlap(base: string, next: string): string {
  const cleanNext = next.trim()
  if (!cleanNext) return base
  if (!base) return cleanNext

  const maxOverlap = Math.min(350, base.length, cleanNext.length)
  for (let len = maxOverlap; len >= 16; len -= 1) {
    if (base.endsWith(cleanNext.slice(0, len))) {
      return base + cleanNext.slice(len)
    }
  }
  return `${base}\n${cleanNext}`
}

/**
 * n8n fragmenta notas largas en múltiples filas de `notas` con la misma `rutaVault`.
 * Reensambla esos fragmentos en una sola `MemoryNote` completa para el grafo y el lector.
 */
function reassembleFragmentedNotes(rawNotes: MemoryNote[]): MemoryNote[] {
  const grouped = new Map<string, MemoryNote[]>()
  const standalone: MemoryNote[] = []

  for (const note of rawNotes) {
    const key = note.rutaVault.trim().toLowerCase()
    if (!key) {
      standalone.push(note)
      continue
    }
    const list = grouped.get(key)
    if (list) list.push(note)
    else grouped.set(key, [note])
  }

  const merged: MemoryNote[] = [...standalone]

  for (const fragments of grouped.values()) {
    if (fragments.length === 1) {
      merged.push(fragments[0]!)
      continue
    }

    const ordered = [...fragments].sort((a, b) => a.id - b.id)
    const first = ordered[0]!
    let fullContent = first.content

    for (let i = 1; i < ordered.length; i += 1) {
      const frag = ordered[i]!
      // mi_memoria() separa la primera línea de cada fila en `title` y el resto en `content`.
      const fragText = frag.content ? `${frag.title}\n${frag.content}` : frag.title
      fullContent = stitchWithOverlap(fullContent, fragText)
    }

    const uniqueConcepts = new Set<string>()
    for (const frag of ordered) {
      for (const concept of frag.conceptos) {
        if (concept.trim()) uniqueConcepts.add(concept.trim())
      }
    }

    merged.push({
      ...first,
      content: fullContent.trim(),
      conceptos: [...uniqueConcepts],
    })
  }

  return merged.sort((a, b) => (Date.parse(b.creadoEn) || 0) - (Date.parse(a.creadoEn) || 0))
}

export class SupabaseMemoryRepository implements MemoryRepository {
  async getStudentMemory(): Promise<StudentMemory | null> {
    const { data, error } = await supabase.rpc('mi_memoria')
    if (error) throw new Error(error.message)
    if (!data) return null

    const memoria = data as MiMemoria
    const normalized: MemoryNote[] = memoria.notes.map((nota) => ({
      ...nota,
      tipo: TIPOS.find((tipo) => tipo === nota.tipo) ?? 'concepto',
      fuente: FUENTES.find((fuente) => fuente === nota.fuente) ?? 'otra',
      conceptos: nota.conceptos ?? [],
      rutaVault: nota.rutaVault ?? '',
    }))

    return {
      profile: { ...memoria.profile, vault: memoria.profile.vault ?? 'sin vault' },
      notes: reassembleFragmentedNotes(normalized),
    }
  }
}
