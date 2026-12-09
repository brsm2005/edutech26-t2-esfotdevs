export interface SpeechToTextGateway {
  transcribe(audio: Blob): Promise<string>
}
