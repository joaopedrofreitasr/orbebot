import { startOfDayBrasilia } from "@/lib/ai/limits";

export type ConversationSummary = { id: string; title: string; updatedAt: string };
export type GroupKey = "today" | "week" | "older";
export type ConversationGroup = { key: GroupKey; items: ConversationSummary[] };

/** Conversas agrupadas em Hoje / Esta semana / Antes (dia de Brasília). */
export function groupConversations(
  list: ConversationSummary[],
  now: Date = new Date(),
): ConversationGroup[] {
  const today = new Date(startOfDayBrasilia(now)).getTime();
  const week = today - 6 * 24 * 60 * 60 * 1000;
  const groups: Record<GroupKey, ConversationSummary[]> = { today: [], week: [], older: [] };
  for (const c of list) {
    const t = new Date(c.updatedAt).getTime();
    groups[t >= today ? "today" : t >= week ? "week" : "older"].push(c);
  }
  return (["today", "week", "older"] as const)
    .map((key) => ({ key, items: groups[key] }))
    .filter((g) => g.items.length > 0);
}
