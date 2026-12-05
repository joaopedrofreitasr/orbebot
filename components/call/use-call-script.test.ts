import { describe, expect, it } from "vitest";
import type { LessonScript } from "@/components/whiteboard/schema";
import { planIndexOf } from "./use-call-script";

const script = {
  title: "Pitágoras",
  plan: ["Triângulo retângulo", "Fórmula", "Exemplo"],
  steps: [
    { say: "a", plan_index: 0, do: [] },
    { say: "b", do: [] },
    { say: "c", plan_index: 1, do: [] },
    { say: "d", plan_index: 2, do: [] },
  ],
} as LessonScript;

describe("plano da aula com roteiro", () => {
  it("marca a etapa do passo que está na lousa", () => {
    expect(planIndexOf(script, -1)).toBe(0);
    expect(planIndexOf(script, 1)).toBe(0);
    expect(planIndexOf(script, 2)).toBe(1);
    expect(planIndexOf(script, 3)).toBe(2);
    expect(planIndexOf(script, 99)).toBe(2);
  });
});
