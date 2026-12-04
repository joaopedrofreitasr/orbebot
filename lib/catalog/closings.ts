/**
 * Frases de encerramento das aulas prontas: o Orbe fala uma delas (sorteada)
 * quando o pacote pós-aula fica pronto. São gravadas uma vez com a voz do Orbe
 * pelo workflow "Catálogo de aulas" em `encerramento/<versão>/<i>.mp3`.
 * Mudou o texto? A versão muda e o workflow grava de novo.
 */

export const CLOSING_SLUG = "encerramento";

export const CLOSING_LINES = [
  "E com isso a aula termina! Já preparei flashcards, questões e um resumo deste tema para você. Está tudo aqui embaixo e nas suas telas de estudo.",
  "Mandou bem acompanhando até o fim! Para fixar o que vimos, deixei prontos flashcards, umas questões para praticar e um resumo para revisar quando quiser.",
  "Aula concluída! Agora é hora de praticar: separei flashcards, questões e um resumo deste conteúdo. Comece pelos flashcards, que é rapidinho.",
  "Chegamos ao fim. Enquanto você assistia, eu preparei seu material de estudo: flashcards, questões e um resumo. Já está tudo te esperando.",
  "Pronto, terminamos! Quem pratica logo depois da aula aprende muito mais. Por isso já deixei flashcards, questões e um resumo prontos para você.",
  "Fim da aula! Seu kit de revisão já está montado: flashcards para memorizar, questões para treinar e um resumo para consultar sempre que precisar.",
  "Muito bem, aula encerrada! Preparei flashcards, questões e um resumo sobre o que vimos. Faça as questões com calma e confira cada passo.",
  "E é isso por hoje! Para o conteúdo não escapar, criei flashcards, questões e um resumo só para você. Uma revisão rápida amanhã já faz diferença.",
  "Terminamos a explicação! Agora é com você: os flashcards, as questões e o resumo deste tema já estão nas suas telas. Se surgir dúvida, é só me chamar.",
  "Ótimo trabalho! Já coloquei flashcards, questões e um resumo deste tema na sua área de estudo. Bora praticar enquanto está tudo fresquinho na cabeça!",
] as const;

/** Versão do texto (FNV-1a de 32 bits em base 36): muda quando uma frase muda. */
export function closingsVersion(lines: readonly string[] = CLOSING_LINES): string {
  let h = 0x811c9dc5;
  for (const ch of lines.join("\n")) {
    h ^= ch.codePointAt(0) ?? 0;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/** Caminho do mp3 da frase `i` no bucket do catálogo. */
export function closingPath(i: number): string {
  return `${CLOSING_SLUG}/${closingsVersion()}/${i}.mp3`;
}
