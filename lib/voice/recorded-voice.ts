import { estimateSpeechMs, type SpeakOptions, type VoiceProvider } from "./voice-provider";

/**
 * Voz gravada das aulas do catálogo: cada fala ("say") tem um mp3 com a voz do
 * Orbe. A lousa pede a fala pelo texto; se não houver áudio para ela (ou o
 * áudio falhar), usa a voz reserva (navegador) e a aula segue.
 */
export class RecordedVoice implements VoiceProvider {
  readonly id = "recorded";
  private readonly clips: Map<string, string>;
  private readonly cache = new Map<string, HTMLAudioElement>();
  private current: HTMLAudioElement | null = null;

  constructor(
    clips: Array<{ text: string; url: string }>,
    private readonly fallback: VoiceProvider,
  ) {
    this.clips = new Map(clips.map((c) => [c.text, c.url]));
    // Baixa as primeiras falas já: o começo da aula não espera a rede.
    for (const c of clips.slice(0, 2)) this.audioFor(c.url);
  }

  isAvailable(): boolean {
    return typeof window !== "undefined" && typeof Audio !== "undefined";
  }

  private audioFor(url: string): HTMLAudioElement | null {
    if (!this.isAvailable()) return null;
    let audio = this.cache.get(url);
    if (!audio) {
      audio = new Audio(url);
      audio.preload = "auto";
      this.cache.set(url, audio);
    }
    return audio;
  }

  /** Começa a baixar a fala seguinte enquanto a atual toca. */
  private preloadAfter(text: string) {
    const urls = [...this.clips.values()];
    const i = urls.indexOf(this.clips.get(text) ?? "");
    const next = urls[i + 1];
    if (i >= 0 && next) this.audioFor(next);
  }

  speak(text: string, opts: SpeakOptions): Promise<void> {
    const url = this.clips.get(text);
    const audio = url ? this.audioFor(url) : null;
    if (!audio) return this.fallback.speak(text, opts);
    if (opts.signal?.aborted) return Promise.resolve();
    this.preloadAfter(text);

    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        audio.removeEventListener("ended", finish);
        audio.removeEventListener("error", onError);
        opts.signal?.removeEventListener("abort", onAbort);
        if (this.current === audio) this.current = null;
        resolve();
      };
      const onAbort = () => {
        audio.pause();
        finish();
      };
      // Áudio com problema: a voz reserva fala no lugar e a aula segue.
      const onError = () => {
        if (done) return;
        done = true;
        clearTimeout(guard);
        audio.removeEventListener("ended", finish);
        audio.removeEventListener("error", onError);
        opts.signal?.removeEventListener("abort", onAbort);
        void this.fallback.speak(text, opts).then(resolve);
      };
      // Limite de segurança: nenhuma fala trava a aula.
      const guard = setTimeout(finish, estimateSpeechMs(text, opts.rate) * 3 + 10_000);

      audio.addEventListener("ended", finish);
      audio.addEventListener("error", onError);
      opts.signal?.addEventListener("abort", onAbort, { once: true });
      this.current?.pause();
      this.current = audio;
      audio.currentTime = 0;
      audio.playbackRate = Math.min(2, Math.max(0.5, opts.rate));
      audio.play().catch(onError);
    });
  }

  cancel(): void {
    this.current?.pause();
    this.current = null;
    this.fallback.cancel();
  }
}

/** URL pública de um áudio do catálogo (bucket público, sem dados pessoais). */
export function catalogAudioUrl(supabaseUrl: string, path: string): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/catalog-audio/${encoded}`;
}
