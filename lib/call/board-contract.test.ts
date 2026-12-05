import { describe, expect, it } from "vitest";
import { parseLessonPlan } from "./board-contract";

describe("plano da aula publicado pelo agente", () => {
  it("lê passos e passo atual", () => {
    expect(
      parseLessonPlan(JSON.stringify({ steps: ["Forma geral", "Bhaskara"], current: 1 })),
    ).toEqual({ steps: ["Forma geral", "Bhaskara"], current: 1 });
  });

  it("ignora plano ausente, quebrado ou fora do formato", () => {
    expect(parseLessonPlan(undefined)).toBeNull();
    expect(parseLessonPlan("{")).toBeNull();
    expect(parseLessonPlan(JSON.stringify({ steps: [], current: 0 }))).toBeNull();
    expect(parseLessonPlan(JSON.stringify({ steps: ["a"], current: -1 }))).toBeNull();
    expect(
      parseLessonPlan(JSON.stringify({ steps: Array.from({ length: 7 }, () => "x"), current: 0 })),
    ).toBeNull();
  });
});
