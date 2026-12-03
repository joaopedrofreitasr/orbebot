import { z } from "zod";

/**
 * Laboratório de voz: no link de teste (preview), o aluno escolhe a voz do
 * Orbe antes da aula e vê quanto ele falou. Os modelos de cada voz ficam no
 * agente (agent/src/voices.ts); aqui só os IDs (conferidos por
 * lib/ai/persona-sync.test.ts).
 */
export const VOICE_IDS = ["atual", "inworld-mini", "inworld-2", "xai"] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

/** Atributo que o agente publica na sala durante o teste. */
export const ATTR_VOICE_LAB = "orbe.lab";

/** Números que o agente publica (nada do que foi dito). */
export const voiceLabStatsSchema = z.object({
  voice: z.enum(VOICE_IDS),
  fallback: z.string().max(120).nullable(),
  ttsChars: z.number().int().nonnegative(),
  ttsSeconds: z.number().nonnegative(),
  callSeconds: z.number().nonnegative(),
  turns: z.number().int().nonnegative(),
  /** Último problema da aula (ex.: ruído ignorado, erro do Claude). */
  issue: z.string().max(120).nullable().optional(),
});
export type VoiceLabStats = z.infer<typeof voiceLabStatsSchema>;

export function parseVoiceLabStats(raw: string | undefined): VoiceLabStats | null {
  if (!raw) return null;
  try {
    const parsed = voiceLabStatsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
