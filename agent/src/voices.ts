/**
 * Vozes do laboratório de voz (só no link de teste). VOICE_IDS e
 * ATTR_VOICE_LAB são cópias de lib/call/voice-lab.ts (conferidas por
 * lib/ai/persona-sync.test.ts). Sem dependências: o app importa este arquivo
 * no teste.
 */
export const VOICE_IDS = ["atual", "inworld-mini", "inworld-2", "xai", "cartesia"] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export const ATTR_VOICE_LAB = "orbe.lab";

/** Modelo "provedor/modelo:voz" do LiveKit Inference para cada voz em teste. */
const VOICE_MODELS: Record<Exclude<VoiceId, "atual">, string> = {
  // Inworld: Heitor é uma voz masculina brasileira.
  "inworld-mini": "inworld/inworld-tts-1.5-mini:Heitor",
  "inworld-2": "inworld/inworld-tts-2:Heitor",
  xai: "xai/tts-1:Rex",
  // Referência de qualidade (a mesma da voz reserva).
  cartesia: "cartesia/sonic-3",
};

/** Modelo de voz da aula: o padrão do ambiente, ou o escolhido no teste. */
export function ttsModelFor(voice: VoiceId | undefined, defaultModel: string): string {
  return !voice || voice === "atual" ? defaultModel : VOICE_MODELS[voice];
}

type UsageLike = { type?: string; charactersCount?: number; audioDurationMs?: number };

/** Quanto o Orbe falou até agora (caracteres e segundos de voz). Só números. */
export function speechTotals(usage: readonly UsageLike[]): { chars: number; seconds: number } {
  const tts = usage.filter((u) => u.type === "tts_usage");
  const chars = tts.reduce((acc, u) => acc + Math.max(0, u.charactersCount ?? 0), 0);
  const ms = tts.reduce((acc, u) => acc + Math.max(0, u.audioDurationMs ?? 0), 0);
  return { chars: Math.round(chars), seconds: Math.round(ms / 100) / 10 };
}
