/**
 * Voz do Orbe: números da fala (só para o log) e ajustes de velocidade de cada
 * fornecedor. Sem dependências (o teste do app importa este arquivo).
 */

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
