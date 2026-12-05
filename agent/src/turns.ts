/**
 * Filtro de ruído: às vezes o microfone capta um som (respiração, teclado,
 * "hum") e a transcrição vira uma "fala" sem sentido. Nesses casos o Orbe não
 * responde, em vez de dizer "não entendi". Sem dependências (testável).
 */
const FILLERS = new Set([
  "hum",
  "humm",
  "hm",
  "hmm",
  "mm",
  "mhm",
  "ah",
  "ahn",
  "aah",
  "eh",
  "ehh",
  "uh",
  "uhm",
  "ã",
  "hã",
  "han",
  "ué",
]);

/** true se a transcrição parece só ruído ou som solto (sem palavra de verdade). */
export function isNoiseTranscript(text: string | undefined): boolean {
  const words = (text ?? "")
    .toLowerCase()
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const real = words.filter((w) => (w.length >= 2 || /\d/.test(w)) && !FILLERS.has(w));
  return real.length === 0;
}
