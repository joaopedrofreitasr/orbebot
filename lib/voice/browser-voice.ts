import { estimateSpeechMs, wait, type SpeakOptions, type VoiceProvider } from "./voice-provider";

const MAX_UTTERANCE_MS = 45_000;
const START_TIMEOUT_MS = 1_600;

/** Voz do navegador (speechSynthesis), pt-BR. Chrome, Edge e Safari. */
export class BrowserVoice implements VoiceProvider {
  readonly id = "browser";

  isAvailable(): boolean {
    return (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      "SpeechSynthesisUtterance" in window
    );
  }

  private pickVoice(): SpeechSynthesisVoice | null {
    try {
      const voices = window.speechSynthesis.getVoices();
      return (
        voices.find((v) => /pt[-_]BR/i.test(v.lang)) ??
        voices.find((v) => /^pt/i.test(v.lang)) ??
        null
      );
    } catch {
      return null;
    }
  }

  speak(text: string, { rate, signal }: SpeakOptions): Promise<void> {
    if (!this.isAvailable()) return wait(estimateSpeechMs(text, rate), signal);
    if (signal?.aborted) return Promise.resolve();

    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "pt-BR";
      const voice = this.pickVoice();
      if (voice) utterance.voice = voice;
      utterance.rate = Math.min(1.6, 0.96 * rate);

      let started = false;
      let finished = false;
      const timers: ReturnType<typeof setTimeout>[] = [];

      const finish = () => {
        if (finished) return;
        finished = true;
        timers.forEach(clearTimeout);
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };
      const onAbort = () => {
        synth.cancel();
        finish();
      };

      utterance.onstart = () => {
        started = true;
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      signal?.addEventListener("abort", onAbort, { once: true });

      try {
        synth.cancel();
        synth.speak(utterance);
      } catch {
        // Falhou ao falar: segue só com o tempo de leitura.
        timers.push(setTimeout(finish, estimateSpeechMs(text, rate)));
        return;
      }

      // Alguns navegadores não começam a falar (sem vozes, aba em segundo plano):
      // nesse caso, seguimos com o tempo estimado para a aula não travar.
      timers.push(
        setTimeout(() => {
          if (!started && !finished) timers.push(setTimeout(finish, estimateSpeechMs(text, rate)));
        }, START_TIMEOUT_MS),
      );
      timers.push(setTimeout(finish, MAX_UTTERANCE_MS));
    });
  }

  cancel(): void {
    if (this.isAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignora
      }
    }
  }
}
