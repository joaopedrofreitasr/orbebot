import { closingsVersion } from "./closings";

/**
 * Falas fixas do Orbe na "Aula com o Orbe" (entrada, tema encontrado,
 * sugestões). São gravadas uma vez com a voz do Orbe pelo workflow "Catálogo
 * de aulas" em `falas/<versão>/<i>.mp3`. Mudou o texto ou a voz? A versão muda
 * e o workflow grava de novo.
 */

export const LINES_SLUG = "falas";

export const ORBE_LINES = {
  greeting: [
    "Oi! Que bom te ver por aqui. Eu sou o Orbe, seu professor de matemática. Qual tema você quer estudar hoje?",
    "Olá! Bem-vindo à aula. Me conta: qual assunto de matemática você quer aprender agora?",
    "Oi, tudo bem? Eu sou o Orbe. Diga ou escreva o tema que você quer estudar, e eu começo a aula.",
  ],
  found: [
    "Ótima escolha! Tenho uma aula prontinha sobre isso. Vamos começar!",
    "Boa! Encontrei a aula certa para você. Presta atenção na lousa.",
    "Perfeito, tenho essa aula aqui. Vamos lá!",
  ],
  suggest: [
    "Não tenho uma aula exatamente sobre isso, mas separei algumas bem parecidas. Qual você prefere?",
    "Hmm, esse tema exato eu ainda não tenho. Olha estas aulas parecidas e escolha uma.",
  ],
  offTopic: [
    "Esse assunto foge da matemática. Me diga um tema de matemática que eu começo a aula!",
  ],
} as const;

export type OrbeLineKind = keyof typeof ORBE_LINES;

/** Todas as falas, numa ordem fixa (o índice vira o nome do arquivo). */
export const ALL_ORBE_LINES: readonly string[] = Object.values(ORBE_LINES).flat();

export function orbeLinesVersion(): string {
  return closingsVersion(ALL_ORBE_LINES);
}

export function orbeLinePath(i: number): string {
  return `${LINES_SLUG}/${orbeLinesVersion()}/${i}.mp3`;
}

/** Uma fala sorteada do tipo pedido. */
export function pickLine(kind: OrbeLineKind, random: () => number = Math.random): string {
  const lines = ORBE_LINES[kind];
  return lines[Math.floor(random() * lines.length)] ?? lines[0];
}
