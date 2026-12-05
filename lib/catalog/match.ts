import { z } from "zod";
import { CATALOG_TOPICS, normalizeTitle } from "./topics";

/**
 * Aula com o Orbe: o aluno pede um tema e o Orbe procura entre as aulas
 * prontas. Primeiro a busca local (sem custo); se ela não decidir, o Haiku
 * escolhe pela lista (lib/ai/catalog-match.ts).
 */

export type MatchItem = { slug: string; title: string };

export type MatchResult =
  { kind: "match"; slug: string } | { kind: "suggest"; slugs: string[] } | { kind: "off_topic" };

/** Palavras que não ajudam a achar o tema. */
const STOPWORDS = new Set(
  (
    "a o as os um uma uns umas de da do das dos e em no na nos nas para pra por com sem " +
    "que como qual quais sobre aula aulas quero queria gostaria aprender estudar entender " +
    "explicar explica me mim eu voce orbe professor tema assunto materia matematica " +
    "hoje agora favor ajuda ajudar sobre isso essa esse ver fazer saber"
  ).split(" "),
);

export function keywords(text: string): string[] {
  return normalizeTitle(text)
    .split(" ")
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Pontua cada aula pelo pedido: fração das palavras do pedido que aparecem no
 * título (vale mais) ou no pedido original do tema. Devolve as melhores.
 */
export function searchCatalog(
  query: string,
  items: readonly MatchItem[],
  limit = 3,
): { slug: string; score: number }[] {
  const words = keywords(query);
  if (!words.length) return [];
  const requests = new Map(CATALOG_TOPICS.map((t) => [t.slug, normalizeTitle(t.request)]));
  const scored = items.map((item) => {
    const title = ` ${normalizeTitle(item.title)} `;
    const extra = ` ${requests.get(item.slug) ?? ""} `;
    let score = 0;
    for (const w of words) {
      if (title.includes(` ${w} `)) score += 1;
      else if (title.includes(w)) score += 0.7;
      else if (extra.includes(w)) score += 0.4;
    }
    return { slug: item.slug, score: score / words.length };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/**
 * Decide sem IA quando dá: título idêntico, ou todas as palavras do pedido no
 * título de uma única aula. Senão, null (o Haiku decide).
 */
export function localMatch(query: string, items: readonly MatchItem[]): string | null {
  const wanted = normalizeTitle(query);
  const exact = items.find((i) => normalizeTitle(i.title) === wanted);
  if (exact) return exact.slug;
  const full = searchCatalog(query, items, items.length).filter((s) => s.score >= 1);
  if (full.length === 1 && full[0]) return full[0].slug;
  // Várias aulas com todas as palavras: vale a que não tem palavra a mais no
  // título ("juros compostos" é "Juros compostos", não "Tempo nos juros compostos").
  const words = new Set(keywords(query));
  const same = full.filter((s) => {
    const title = keywords(items.find((i) => i.slug === s.slug)?.title ?? "");
    return title.length === words.size && title.every((w) => words.has(w));
  });
  return same.length === 1 && same[0] ? same[0].slug : null;
}

/** Lista de temas no prompt (fixa: o prompt caching reaproveita). */
export function catalogList(): string {
  return CATALOG_TOPICS.map((t) => `${t.slug} | ${t.title}`).join("\n");
}

/** Resposta do Haiku (JSON). */
export const aiMatchSchema = z.object({
  status: z.enum(["match", "suggest", "off_topic"]),
  slug: z.string().nullable(),
  suggestions: z.array(z.string()).max(5),
});

export const aiMatchJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["status", "slug", "suggestions"],
  properties: {
    status: { type: "string", enum: ["match", "suggest", "off_topic"] },
    slug: { type: ["string", "null"] },
    suggestions: { type: "array", items: { type: "string" } },
  },
} as const;

/** Confere a escolha do Haiku contra o catálogo publicado (nunca inventa aula). */
export function toMatchResult(
  ai: z.infer<typeof aiMatchSchema>,
  items: readonly MatchItem[],
  query: string,
): MatchResult {
  const known = new Set(items.map((i) => i.slug));
  if (ai.status === "off_topic") return { kind: "off_topic" };
  if (ai.status === "match" && ai.slug && known.has(ai.slug))
    return { kind: "match", slug: ai.slug };
  const slugs = [...new Set([ai.slug ?? "", ...ai.suggestions])].filter((s) => known.has(s));
  // Sem sugestão válida: as melhores da busca local.
  const fallback = searchCatalog(query, items).map((s) => s.slug);
  return { kind: "suggest", slugs: (slugs.length ? slugs : fallback).slice(0, 3) };
}
