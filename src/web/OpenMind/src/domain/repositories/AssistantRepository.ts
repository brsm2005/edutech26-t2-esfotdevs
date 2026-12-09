import type {
  AssistantConversation,
  AssistantMessage,
  AssistantMessageRole,
  AssistantReply,
} from '@domain/entities/AssistantChat'
import type { MemoryNote } from '@domain/entities/MemoryNote'

export interface AssistantHistoryTurn {
  readonly rol: AssistantMessageRole
  readonly contenido: string
}

export interface AssistantSendContext {
  readonly history?: readonly AssistantHistoryTurn[]
  readonly notes?: readonly MemoryNote[]
}

export interface AssistantRepository {
  listConversations(): Promise<readonly AssistantConversation[]>
  getMessages(conversationId: string): Promise<readonly AssistantMessage[]>
  sendMessage(
    message: string,
    conversationId?: string,
    context?: AssistantSendContext,
  ): Promise<AssistantReply>
  deleteConversation(conversationId: string): Promise<void>
}
