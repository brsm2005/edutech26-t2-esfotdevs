import {
  ASSISTANT_MAX_MESSAGE_LENGTH,
  type AssistantConversation,
  type AssistantMessage,
  type AssistantReply,
} from '@domain/entities/AssistantChat'
import type { AssistantRepository, AssistantSendContext } from '@domain/repositories/AssistantRepository'

export class AssistantChatUseCase {
  private readonly assistantRepository: AssistantRepository

  constructor(assistantRepository: AssistantRepository) {
    this.assistantRepository = assistantRepository
  }

  listConversations(): Promise<readonly AssistantConversation[]> {
    return this.assistantRepository.listConversations()
  }

  getMessages(conversationId: string): Promise<readonly AssistantMessage[]> {
    const cleanId = conversationId.trim()
    if (!cleanId) return Promise.resolve([])
    return this.assistantRepository.getMessages(cleanId)
  }

  sendMessage(
    rawMessage: string,
    conversationId?: string,
    context?: AssistantSendContext,
  ): Promise<AssistantReply> {
    const message = rawMessage.trim()
    if (!message) {
      return Promise.reject(new Error('Escribe un mensaje antes de enviar.'))
    }
    if (message.length > ASSISTANT_MAX_MESSAGE_LENGTH) {
      return Promise.reject(new Error(`El mensaje no puede superar ${ASSISTANT_MAX_MESSAGE_LENGTH} caracteres.`))
    }
    return this.assistantRepository.sendMessage(message, conversationId, context)
  }

  deleteConversation(conversationId: string): Promise<void> {
    const cleanId = conversationId.trim()
    if (!cleanId) return Promise.resolve()
    return this.assistantRepository.deleteConversation(cleanId)
  }
}
