import type { SpeechToTextGateway } from '@domain/repositories/SpeechToTextGateway'

export class TranscribeSpeechUseCase {
  private readonly sttGateway: SpeechToTextGateway

  constructor(sttGateway: SpeechToTextGateway) {
    this.sttGateway = sttGateway
  }

  execute(audio: Blob): Promise<string> {
    if (!audio || audio.size === 0) {
      return Promise.reject(new Error('No se grabó ningún audio.'))
    }
    return this.sttGateway.transcribe(audio)
  }
}
