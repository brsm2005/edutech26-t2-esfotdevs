import type { CreateMemoryNoteInput } from '@domain/entities/MemoryNote'
import type { MemoryUploadGateway } from '@domain/repositories/MemoryUploadGateway'

const MAX_CONTENT_LENGTH = 25_000

export class SaveMemoryNoteUseCase {
  private readonly uploadGateway: MemoryUploadGateway

  constructor(uploadGateway: MemoryUploadGateway) {
    this.uploadGateway = uploadGateway
  }

  execute(input: CreateMemoryNoteInput): Promise<void> {
    const titulo = input.titulo.trim()
    const materia = input.materia.trim()
    const rawContent = input.contenido.trim()

    if (!titulo) {
      return Promise.reject(new Error('Escribe un nombre para el nodo o tema.'))
    }
    if (!materia) {
      return Promise.reject(new Error('Indica la materia / tema al que pertenece.'))
    }
    if (rawContent.length > MAX_CONTENT_LENGTH) {
      return Promise.reject(new Error(`El contenido supera el límite de ${MAX_CONTENT_LENGTH} caracteres.`))
    }

    const conceptos = input.conceptos
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 4)

    const contenido = rawContent || `Nodo inicial de ${titulo} en ${materia}.`

    return this.uploadGateway.saveNote({
      titulo,
      contenido,
      materia,
      tipo: input.tipo,
      conceptos,
      materiaNueva: input.materiaNueva,
    })
  }
}
