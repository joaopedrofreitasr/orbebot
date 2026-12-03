/**
 * Abstração de voz do Orbe (CLAUDE.md §6). Hoje: Web Speech API do navegador.
 * Na fase 2, outra implementação (LiveKit + TTS melhor) entra sem mudar a lousa.
 */
export type SpeakOptions = {
  /** Velocidade relativa (1 = normal). */
  rate: number;
  /** Cancela a fala; a promessa resolve logo em seguida. */
  signal?: AbortSignal;
};

export interface VoiceProvider {
  /** Nome para depuração ("browser", "silent"...). */
  readonly id: string;
  /** Se o aparelho consegue falar com esta implementação. */
  isAvailable(): boolean;
  /** Fala o texto. Resolve quando termina, é cancelada ou falha (nunca rejeita). */
  speak(text: string, opts: SpeakOptions): Promise<void>;
  /** Interrompe qualquer fala em andamento. */
  cancel(): void;
}

/** Tempo estimado para ler/ouvir uma frase (também usado como limite de segurança). */
export function estimateSpeechMs(text: string, rate: number): number {
  return (900 + text.length * 60) / Math.max(0.25, rate);
}

/** Espera `ms`, ou menos se o sinal for abortado. */
export function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}
