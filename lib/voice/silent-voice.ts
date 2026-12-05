import { estimateSpeechMs, wait, type SpeakOptions, type VoiceProvider } from "./voice-provider";

/** Sem áudio: só espera o tempo de leitura (voz desligada ou indisponível). */
export class SilentVoice implements VoiceProvider {
  readonly id = "silent";

  isAvailable(): boolean {
    return true;
  }

  speak(text: string, { rate, signal }: SpeakOptions): Promise<void> {
    return wait(estimateSpeechMs(text, rate), signal);
  }

  cancel(): void {}
}
