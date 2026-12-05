import { describe, expect, it } from "vitest";
import {
  charsOf,
  fitBudget,
  isGoogleAudio,
  listChirpVoices,
  monthlyChars,
  synthesize,
  synthesizeBody,
  wavDurationMs,
} from "./google-tts";
import { byPriority, SECOND_WAVE } from "./priority";
import { CATALOG_TOPICS } from "./topics";

function wav(seconds: number, rate = 24_000): Buffer {
  const data = Buffer.alloc(seconds * rate * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  return Buffer.concat([h, data]);
}

describe("voz Google (Chirp 3 HD)", () => {
  it("monta o pedido com o idioma da voz", () => {
    const body = synthesizeBody("Oi", "pt-BR-Chirp3-HD-Charon", "LINEAR16");
    expect(body.voice).toEqual({ languageCode: "pt-BR", name: "pt-BR-Chirp3-HD-Charon" });
    expect(body.audioConfig).toEqual({ audioEncoding: "LINEAR16", sampleRateHertz: 24_000 });
  });

  it("mede a duração do WAV", () => {
    expect(wavDurationMs(wav(2))).toBe(2000);
    expect(wavDurationMs(Buffer.from("nada"))).toBe(0);
  });

  it("sintetiza com a chave no cabeçalho e não tenta de novo em erro definitivo", async () => {
    const calls: RequestInit[] = [];
    const ok = await synthesize("Oi", {
      voice: "pt-BR-Chirp3-HD-Charon",
      key: "k",
      encoding: "MP3",
      fetch: async (_url, init) => {
        calls.push(init);
        return Response.json({ audioContent: Buffer.from("mp3").toString("base64") });
      },
    });
    expect(ok.toString()).toBe("mp3");
    expect((calls[0]?.headers as Record<string, string>)["x-goog-api-key"]).toBe("k");

    let n = 0;
    await expect(
      synthesize("Oi", {
        voice: "v",
        key: "k",
        encoding: "MP3",
        fetch: async () => {
          n++;
          return new Response("", { status: 403 });
        },
      }),
    ).rejects.toThrow("http 403");
    expect(n).toBe(1);
  });

  it("lista só as vozes Chirp 3 HD", async () => {
    const voices = await listChirpVoices("pt-BR", {
      key: "k",
      fetch: async () =>
        Response.json({
          voices: [
            { name: "pt-BR-Wavenet-A", ssmlGender: "FEMALE" },
            { name: "pt-BR-Chirp3-HD-Orus", ssmlGender: "MALE" },
            { name: "pt-BR-Chirp3-HD-Charon", ssmlGender: "MALE" },
          ],
        }),
    });
    expect(voices.map((v) => v.name)).toEqual(["pt-BR-Chirp3-HD-Charon", "pt-BR-Chirp3-HD-Orus"]);
  });

  it("soma os caracteres gravados no mês", () => {
    const now = new Date("2026-12-20T10:00:00Z");
    const audios = [
      { provider: "google", chars: 1000, at: "2026-12-05T00:00:00Z", steps: [] },
      { provider: "google", chars: 500, at: "2026-11-30T23:00:00Z", steps: [] },
      { voice: "livekit", steps: [] },
      null,
    ];
    expect(monthlyChars(audios, now)).toBe(1000);
    expect(isGoogleAudio(audios[0])).toBe(true);
    expect(isGoogleAudio(audios[2])).toBe(false);
  });

  it("respeita o teto de caracteres, na ordem", () => {
    const items = [
      { slug: "a", says: ["x".repeat(400)] },
      { slug: "b", says: ["x".repeat(700)] },
      { slug: "c", says: ["x".repeat(300)] },
    ];
    const { take, left } = fitBudget(items, 1000);
    expect(take.map((i) => i.slug)).toEqual(["a", "c"]);
    expect(left.map((i) => i.slug)).toEqual(["b"]);
    expect(charsOf(take.flatMap((i) => i.says))).toBe(700);
  });
});

describe("ordem de gravação do catálogo", () => {
  it("a segunda leva só tem temas do catálogo e fica no fim", () => {
    const slugs = new Set(CATALOG_TOPICS.map((t) => t.slug));
    for (const s of SECOND_WAVE) expect(slugs.has(s)).toBe(true);
    const ordered = byPriority(CATALOG_TOPICS);
    expect(ordered).toHaveLength(CATALOG_TOPICS.length);
    const firstSecond = ordered.findIndex((t) => SECOND_WAVE.has(t.slug));
    expect(firstSecond).toBe(CATALOG_TOPICS.length - SECOND_WAVE.size);
  });
});
