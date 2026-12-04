import { describe, expect, it } from "vitest";
import { normalizeDeckTitle, summarizeDecks } from "./deck";

describe("normalizeDeckTitle", () => {
  it("limpa espaços e põe maiúscula", () => {
    expect(normalizeDeckTitle("  equação   do 2º grau ")).toBe("Equação do 2º grau");
  });
});

describe("summarizeDecks", () => {
  it("conta cartões e vencidos por baralho", () => {
    const now = new Date("2026-12-04T12:00:00Z");
    const result = summarizeDecks(
      [
        { id: "a", title: "A" },
        { id: "b", title: "B" },
      ],
      [
        { id: "1", deck_id: "a" },
        { id: "2", deck_id: "a" },
        { id: "3", deck_id: "b" },
      ],
      [
        { card_id: "1", due_at: "2026-12-04T11:00:00Z" },
        { card_id: "2", due_at: "2026-12-05T11:00:00Z" },
        { card_id: "3", due_at: "2026-12-04T12:00:00Z" },
      ],
      now,
    );
    expect(result).toEqual([
      { id: "a", title: "A", total: 2, due: 1 },
      { id: "b", title: "B", total: 1, due: 1 },
    ]);
  });
});
