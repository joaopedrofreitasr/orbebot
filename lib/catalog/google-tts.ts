import { z } from "zod";

/**
 * Voz das aulas prontas: Google Cloud Text-to-Speech, voz Chirp 3 HD em pt-BR
 * (decisão do dono do produto, 2026-12-05). Só roda no GitHub Actions, na
 * montagem do catálogo (scripts/catalog). A chave fica no segredo
 * GOOGLE_TTS_API_KEY e nunca vai para o app nem para o log.
 *
 * O Google não cobra o primeiro 1 milhão de caracteres por mês desta voz: o
 * catálogo conta os caracteres gravados no mês e para antes do limite.
 */

export const GOOGLE_TTS_ENDPOINT = "https://texttospeech.googleapis.com/v1";
/**
 * Voz do Orbe nas aulas prontas, escolhida pelo dono do produto nas amostras
 * (2026-12-05): Charon, a mesma voz da aula ao vivo. Vazia: o catálogo não
 * gera nem grava nada.
 */
export const DEFAULT_GOOGLE_VOICE: string = "pt-BR-Chirp3-HD-Charon";
/** Teto de caracteres por mês: 1 milhão grátis menos ~15% de folga. */
export const DEFAULT_MONTHLY_CHARS = 850_000;
const SAMPLE_RATE = 24_000;

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

const synthesizeResponse = z.object({ audioContent: z.string().min(1) });
const voicesResponse = z.object({
  voices: z.array(z.object({ name: z.string(), ssmlGender: z.string().optional() })).default([]),
});

/** Corpo do pedido de síntese (WAV PCM 16 bits, 24 kHz, ou MP3). */
export function synthesizeBody(text: string, voice: string, encoding: "LINEAR16" | "MP3") {
  return {
    input: { text },
    voice: { languageCode: voice.slice(0, 5), name: voice },
    audioConfig:
      encoding === "LINEAR16"
        ? { audioEncoding: encoding, sampleRateHertz: SAMPLE_RATE }
        : { audioEncoding: encoding },
  };
}

/** Duração de um WAV PCM 16 bits mono (cabeçalho de 44 bytes). */
export function wavDurationMs(wav: Buffer): number {
  if (wav.length <= 44 || wav.toString("ascii", 0, 4) !== "RIFF") return 0;
  const rate = wav.readUInt32LE(24) || SAMPLE_RATE;
  const bytesPerSecond = wav.readUInt32LE(28) || rate * 2;
  return Math.round(((wav.length - 44) / bytesPerSecond) * 1000);
}

export class GoogleTtsError extends Error {
  constructor(
    readonly status: number,
    readonly retry: boolean,
  ) {
    super(`google tts: http ${status}`);
    this.name = "GoogleTtsError";
  }
}

/** Sintetiza uma fala. Tenta de novo em erro temporário (429 e 5xx). */
export async function synthesize(
  text: string,
  opts: { voice: string; key: string; encoding: "LINEAR16" | "MP3"; fetch?: FetchLike },
): Promise<Buffer> {
  const doFetch = opts.fetch ?? fetch;
  let last: unknown = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await doFetch(`${GOOGLE_TTS_ENDPOINT}/text:synthesize`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": opts.key },
        body: JSON.stringify(synthesizeBody(text, opts.voice, opts.encoding)),
      });
      if (!res.ok) throw new GoogleTtsError(res.status, res.status === 429 || res.status >= 500);
      const json = synthesizeResponse.parse(await res.json());
      return Buffer.from(json.audioContent, "base64");
    } catch (err) {
      last = err;
      if (err instanceof GoogleTtsError && !err.retry) break;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    }
  }
  throw last instanceof Error ? last : new Error("google tts: falhou");
}

/** Vozes Chirp 3 HD de um idioma (ex.: pt-BR). */
export async function listChirpVoices(
  language: string,
  opts: { key: string; fetch?: FetchLike },
): Promise<{ name: string; gender: string }[]> {
  const doFetch = opts.fetch ?? fetch;
  const res = await doFetch(`${GOOGLE_TTS_ENDPOINT}/voices?languageCode=${language}`, {
    method: "GET",
    headers: { "x-goog-api-key": opts.key },
  });
  if (!res.ok) throw new GoogleTtsError(res.status, false);
  const { voices } = voicesResponse.parse(await res.json());
  return voices
    .filter((v) => v.name.includes("Chirp3-HD"))
    .map((v) => ({ name: v.name, gender: v.ssmlGender ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Caracteres cobrados de um conjunto de falas (o Google conta espaços também). */
export const charsOf = (says: readonly string[]) => says.reduce((n, s) => n + s.length, 0);

/** Áudio gravado com o Google: guarda quando e quantos caracteres (para o teto do mês). */
const googleAudio = z.object({
  provider: z.literal("google"),
  chars: z.number().nonnegative(),
  at: z.string(),
});

/** Mês no formato AAAA-MM (UTC). */
export const monthOf = (d: Date) => d.toISOString().slice(0, 7);

/** Caracteres já gravados com o Google no mês de `now`. */
export function monthlyChars(audios: readonly unknown[], now: Date): number {
  const month = monthOf(now);
  let total = 0;
  for (const a of audios) {
    const g = googleAudio.safeParse(a);
    if (g.success && g.data.at.startsWith(month)) total += g.data.chars;
  }
  return total;
}

export const isGoogleAudio = (audio: unknown) => googleAudio.safeParse(audio).success;

/** Escolhe, na ordem, as aulas que cabem no saldo de caracteres do mês. */
export function fitBudget<T extends { says: string[] }>(
  items: readonly T[],
  remaining: number,
): { take: T[]; left: T[] } {
  const take: T[] = [];
  const left: T[] = [];
  let used = 0;
  for (const item of items) {
    const n = charsOf(item.says);
    if (used + n <= remaining) {
      take.push(item);
      used += n;
    } else left.push(item);
  }
  return { take, left };
}
