/**
 * Grava o áudio das aulas do catálogo com a voz do Orbe (a mesma da call).
 * Roda no GitHub Actions (workflow "Catálogo de aulas"), não no LiveKit Cloud.
 *
 *   node dist/record-audio.js <pendentes.json> <pasta-de-saída>
 *
 * Entrada: [{ "slug": "...", "says": ["frase do passo 1", ...] }]
 * Saída: <pasta>/<slug>/<i>.wav e <pasta>/manifest.json com a duração de cada fala.
 * O log mostra só slugs e números (nunca o texto).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inference, initializeLogger, tts as ttsBase } from "@livekit/agents";
import { z } from "zod";
import { loadConfig } from "./config.js";
import { fallbackVoices, ttsOptionsFor } from "./voices.js";

const pendingSchema = z.array(
  z.object({ slug: z.string().regex(/^[a-z0-9-]{2,60}$/), says: z.array(z.string().max(600)) }),
);

/** Arquivo WAV (PCM 16 bits, mono) a partir das amostras. */
export function wavFile(samples: Int16Array, sampleRate: number): Buffer {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function speak(
  voice: inference.TTS<string>,
  text: string,
): Promise<{ samples: Int16Array; rate: number }> {
  const stream = voice.stream();
  stream.pushText(text);
  stream.endInput();
  const chunks: Int16Array[] = [];
  let rate = 24_000;
  for await (const ev of stream) {
    if (ev === ttsBase.SynthesizeStream.END_OF_STREAM) break;
    rate = ev.frame.sampleRate;
    chunks.push(ev.frame.data);
  }
  stream.close();
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const samples = new Int16Array(total);
  let at = 0;
  for (const c of chunks) {
    samples.set(c, at);
    at += c.length;
  }
  return { samples, rate };
}

async function main() {
  const [input, outDir] = process.argv.slice(2);
  if (!input || !outDir) throw new Error("uso: record-audio <pendentes.json> <pasta>");
  initializeLogger({ pretty: false, level: "warn" });
  const config = loadConfig();
  const pending = pendingSchema.parse(JSON.parse(readFileSync(input, "utf8")));
  const voice = new inference.TTS({
    model: config.ORBE_TTS,
    language: "pt-BR",
    modelOptions: ttsOptionsFor(config.ORBE_TTS, config.ORBE_TTS_SPEED),
    fallback: fallbackVoices(config.ORBE_TTS_FALLBACK, config.ORBE_TTS_SPEED),
  });

  const manifest: Record<string, { voice: string; steps: { file: string; ms: number }[] }> = {};
  for (const lesson of pending) {
    const dir = join(outDir, lesson.slug);
    mkdirSync(dir, { recursive: true });
    const steps: { file: string; ms: number }[] = [];
    let ok = true;
    for (const [i, say] of lesson.says.entries()) {
      let audio: { samples: Int16Array; rate: number } | null = null;
      for (let attempt = 1; attempt <= 3 && !audio?.samples.length; attempt++) {
        try {
          audio = await speak(voice, say);
        } catch (err) {
          console.log(
            `audio[${lesson.slug}]: passo ${i + 1} falhou (tentativa ${attempt})`,
            err instanceof Error ? err.name : "erro",
          );
        }
      }
      if (!audio?.samples.length) {
        ok = false;
        break;
      }
      const file = `${i}.wav`;
      writeFileSync(join(dir, file), wavFile(audio.samples, audio.rate));
      steps.push({ file, ms: Math.round((audio.samples.length / audio.rate) * 1000) });
    }
    if (ok) {
      manifest[lesson.slug] = { voice: config.ORBE_TTS, steps };
      const seconds = Math.round(steps.reduce((s, x) => s + x.ms, 0) / 1000);
      console.log(`audio[${lesson.slug}]: ${steps.length} falas, ${seconds} s`);
    } else {
      console.log(`audio[${lesson.slug}]: incompleto, fica para a próxima execução`);
    }
  }
  writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest));
  await voice.close();
}

// Só roda como programa (não quando um teste importa o arquivo).
if (process.argv[1]?.endsWith("record-audio.js"))
  void main().then(
    () => process.exit(0),
    (err: unknown) => {
      console.error(
        "record-audio falhou:",
        err instanceof Error ? err.message.slice(0, 200) : "erro",
      );
      process.exit(1);
    },
  );
