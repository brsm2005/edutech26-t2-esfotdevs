import type { CreateMemoryNoteInput } from '@domain/entities/MemoryNote'

export interface MemoryUploadGateway {
  saveNote(input: CreateMemoryNoteInput): Promise<void>
}
