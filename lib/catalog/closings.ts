import type { LessonScript, LessonStep } from "@/components/whiteboard/schema";
import { DEFAULT_GOOGLE_VOICE } from "./google-tts";

/**
 * Encerramento das aulas prontas, no passo "Sua vez": o Orbe fala uma destas
 * frases (sorteada) anunciando o material preparado (exercícios, flashcards,
 * resumo). São gravadas uma vez com a voz do Orbe pelo workflow "Catálogo de
 * aulas" em `encerramento/<versão>/<i>.mp3`. Mudou o texto? A versão muda e o
 * workflow grava de novo.
 */

export const CLOSING_SLUG = "encerramento";

export const CLOSING_LINES = [
  "Agora é a sua vez! Preparei exercícios para você resolver, alguns flashcards e um resumo, além de materiais interessantes para você estudar.",
  "Sua vez de brilhar! Deixei exercícios prontos para você resolver, flashcards para revisar e um resumo com materiais para estudar com calma.",
  "Agora é com você! Separei exercícios para você praticar, alguns flashcards e um resumo, junto com materiais interessantes sobre o tema.",
  "Chegou a sua vez! Preparei uma lista de exercícios para você resolver, flashcards para fixar e um resumo para estudar quando quiser.",
  "Sua vez agora! Montei exercícios para você resolver, flashcards para treinar a memória e um resumo com os pontos principais da aula.",
  "Agora é a sua vez de praticar! Já preparei exercícios, alguns flashcards e um resumo, além de materiais interessantes para você estudar.",
  "A partir daqui, é com você! Preparei exercícios para resolver, flashcards para revisar e um resumo caprichado para você estudar.",
  "Sua vez! Para fixar tudo o que vimos, deixei exercícios para você resolver, alguns flashcards e um resumo com materiais para consultar.",
  "Agora é a sua vez! Tem exercícios esperando por você, flashcards para revisar e um resumo com materiais interessantes sobre o assunto.",
  "Hora de praticar, é a sua vez! Preparei exercícios para você resolver, flashcards e um resumo para você estudar no seu ritmo.",
  "Sua vez de mostrar o que aprendeu! Preparei exercícios, alguns flashcards e um resumo, além de materiais para você aprofundar o tema.",
  "Agora é com você! Já estão prontos os exercícios para você resolver, os flashcards para revisar e um resumo para estudar sempre que precisar.",
  "Chegou a sua vez! Deixei exercícios para você treinar, flashcards para memorizar e um resumo com materiais interessantes sobre essa aula.",
  "Sua vez agora! Preparei exercícios para você resolver com calma, alguns flashcards rápidos e um resumo para você revisar depois.",
  "Agora é a sua vez de colocar a mão na massa! Preparei exercícios, flashcards e um resumo, além de materiais para você estudar.",
  "É a sua vez! Separei exercícios para você resolver, flashcards para fixar as ideias principais e um resumo com materiais de apoio.",
  "Agora é com você! Montei exercícios para praticar, alguns flashcards e um resumo, tudo pensado para você estudar esse conteúdo.",
  "Sua vez! Preparei exercícios para você resolver, flashcards para revisar amanhã e um resumo com materiais interessantes para estudar.",
  "Agora é a sua vez! Já deixei prontos exercícios para você resolver, alguns flashcards e um resumo para você consultar quando quiser.",
  "Sua vez de praticar! Preparei exercícios no seu nível, flashcards para memorizar e um resumo com materiais para você estudar.",
  "Agora é a sua vez! Para não esquecer nada, preparei exercícios, alguns flashcards e um resumo, além de materiais sobre o tema.",
  "Chegou a hora de você tentar! Preparei exercícios para resolver, flashcards para revisar e um resumo com os pontos mais importantes.",
  "Sua vez! Deixei para você exercícios para resolver, alguns flashcards e um resumo, junto com materiais interessantes para estudar.",
  "Agora é com você! Preparei exercícios para treinar, flashcards para revisar em poucos minutos e um resumo para estudar com calma.",
  "É a sua vez! Separei exercícios para você resolver, alguns flashcards e um resumo, além de materiais que vão te ajudar a estudar.",
  "Sua vez agora! Tem exercícios prontos para você resolver, flashcards para fixar e um resumo com materiais para você revisar a aula.",
  "Agora é a sua vez! Preparei exercícios para você praticar, flashcards para lembrar dos pontos principais e um resumo para estudar depois.",
  "Chegou a sua vez! Já estão te esperando exercícios para resolver, alguns flashcards e um resumo com materiais interessantes.",
  "Sua vez de treinar! Preparei exercícios, flashcards e um resumo desta aula, além de materiais para você estudar no seu tempo.",
  "Agora é com você! Preparei exercícios para você resolver, alguns flashcards e um resumo, com materiais interessantes para seguir estudando.",
] as const;

/** Voz das frases gravadas: trocar a voz muda a versão e o workflow grava de novo. */
export const CLOSINGS_VOICE = DEFAULT_GOOGLE_VOICE;

/**
 * Versão do texto e da voz (FNV-1a de 32 bits em base 36): muda quando uma
 * frase ou a voz muda.
 */
export function closingsVersion(
  lines: readonly string[] = CLOSING_LINES,
  voice: string = CLOSINGS_VOICE,
): string {
  let h = 0x811c9dc5;
  // Sem voz do Google (a gravação antiga), a versão depende só do texto.
  for (const ch of (voice ? [voice, ...lines] : lines).join("\n")) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Caminho do mp3 da frase `i` no bucket do catálogo. */
export function closingPath(i: number): string {
  return `${CLOSING_SLUG}/${closingsVersion()}/${i}.mp3`;
}

/** Uma frase sorteada. */
export function pickClosing(random: () => number = Math.random): string {
  return CLOSING_LINES[Math.floor(random() * CLOSING_LINES.length)] ?? CLOSING_LINES[0];
}

/** O passo é o "Sua vez" (exercício do aluno na lousa)? */
export function isYourTurnStep(step: LessonStep): boolean {
  return step.do.some((a) => a.type === "title" && /sua vez/i.test(a.text));
}

/**
 * Troca a fala do último passo ("Sua vez") pela frase de encerramento. A lousa
 * continua mostrando o exercício; sem "Sua vez" no fim, o roteiro fica igual.
 */
export function withClosing(script: LessonScript, line: string): LessonScript {
  const last = script.steps.at(-1);
  if (!last || !isYourTurnStep(last)) return script;
  return { ...script, steps: [...script.steps.slice(0, -1), { ...last, say: line }] };
}
