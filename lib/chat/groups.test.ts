import { describe, expect, it } from "vitest";
import { groupConversations } from "./groups";

describe("grupos de conversas", () => {
  it("hoje, esta semana e antes, no dia de Brasília", () => {
    const now = new Date("2026-12-04T15:00:00Z"); // 12h em Brasília
    const groups = groupConversations(
      [
        { id: "a", title: "A", updatedAt: "2026-12-04T04:00:00Z" }, // 01h de hoje
        { id: "b", title: "B", updatedAt: "2026-12-04T02:00:00Z" }, // 23h de ontem
        { id: "c", title: "C", updatedAt: "2026-11-20T12:00:00Z" },
      ],
      now,
    );
    expect(groups.map((g) => [g.key, g.items.map((i) => i.id)])).toEqual([
      ["today", ["a"]],
      ["week", ["b"]],
      ["older", ["c"]],
    ]);
  });
});
