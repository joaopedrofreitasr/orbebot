/** Título do baralho: o tema, sem espaços sobrando, com a 1ª letra maiúscula. */
export function normalizeDeckTitle(topic: string): string {
  const t = topic.replace(/\s+/g, " ").trim().slice(0, 120);
  return t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1);
}

export type DeckSummary = { id: string; title: string; total: number; due: number };

/** Conta cartões e vencidos por baralho. */
export function summarizeDecks(
  decks: { id: string; title: string }[],
  cards: { id: string; deck_id: string }[],
  states: { card_id: string; due_at: string }[],
  now: Date,
): DeckSummary[] {
  const due = new Set(states.filter((s) => new Date(s.due_at) <= now).map((s) => s.card_id));
  return decks.map((d) => {
    const own = cards.filter((c) => c.deck_id === d.id);
    return {
      id: d.id,
      title: d.title,
      total: own.length,
      due: own.filter((c) => due.has(c.id)).length,
    };
  });
}
