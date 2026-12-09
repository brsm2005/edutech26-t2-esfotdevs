import type { TtsHealthStatus, TtsSynthesisOptions } from '@domain/entities/AssistantChat'

export interface TextToSpeechGateway {
  checkHealth(): Promise<TtsHealthStatus>
  synthesize(text: string, options?: TtsSynthesisOptions): Promise<Blob>
}
