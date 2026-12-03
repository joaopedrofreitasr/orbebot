/**
 * Vozes do laboratório de voz (só no link de teste). VOICE_IDS e
 * ATTR_VOICE_LAB são cópias de lib/call/voice-lab.ts (conferidas por
 * lib/ai/persona-sync.test.ts). Sem dependências: o app importa este arquivo
 * no teste.
 */
export const VOICE_IDS = ["atual", "inworld-mini", "inworld-2", "xai"] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

export const ATTR_VOICE_LAB = "orbe.lab";

/** Modelo "provedor/modelo:voz" do LiveKit Inference para cada voz em teste. */
const VOICE_MODELS: Record<Exclude<VoiceId, "atual">, string> = {
  // Inworld: Heitor é uma voz masculina brasileira.
  "inworld-mini": "inworld/inworld-tts-1.5-mini:Heitor",
  "inworld-2": "inworld/inworld-tts-2:Heitor",
  xai: "xai/tts-1:Rex",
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

/** Como a voz do Gemini deve falar (ele aceita direção em texto, não um número). */
export const SPEECH_STYLE =
  "Fale em português do Brasil, devagar e com calma, como um professor explicando na lousa, com pequenas pausas entre as ideias.";

/**
 * Opções de velocidade de cada fornecedor de voz (1 = normal; 0,85 = 15% mais devagar).
 * Fornecedor sem opção conhecida: sem ajuste.
 */
export function ttsOptionsFor(model: string, rate: number): Record<string, unknown> {
  switch (model.split("/")[0]) {
    case "inworld":
      return { speaking_rate: rate };
    case "xai":
      return { speed: rate };
    case "google":
      return { style: SPEECH_STYLE };
    default:
      return {};
  }
}

/** Vozes reserva ("a,b,c"), cada uma com a mesma velocidade. */
export function fallbackVoices(
  list: string,
  rate: number,
): Array<{ model: string; voice: string; extraKwargs: Record<string, unknown> }> {
  return list
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean)
    .map((m) => {
      const i = m.lastIndexOf(":");
      const model = i > 0 ? m.slice(0, i) : m;
      return { model, voice: i > 0 ? m.slice(i + 1) : "", extraKwargs: ttsOptionsFor(model, rate) };
    });
}
