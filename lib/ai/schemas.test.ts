import { describe, expect, it } from "vitest";
import { askInputSchema, lessonInputSchema } from "./schemas";

describe("entradas das rotas", () => {
  it("aula: tema limpo e ano opcional", () => {
    expect(lessonInputSchema.parse({ topic: "  equação   do 2º grau " })).toEqual({
      topic: "equação do 2º grau",
    });
    expect(lessonInputSchema.safeParse({ topic: "ab" }).success).toBe(false);
    expect(lessonInputSchema.safeParse({ topic: "x".repeat(201) }).success).toBe(false);
    expect(lessonInputSchema.safeParse({ topic: "frações", grade: 4 }).success).toBe(false);
    expect(lessonInputSchema.safeParse({ topic: "frações", school_id: "x" }).success).toBe(false);
  });

  it("pergunta: obrigatória e curta", () => {
    expect(askInputSchema.safeParse({ topic: "Bhaskara", question: "por que Δ?" }).success).toBe(
      true,
    );
    expect(askInputSchema.safeParse({ topic: "Bhaskara", question: " " }).success).toBe(false);
    expect(askInputSchema.safeParse({ topic: "Bhaskara", question: "x".repeat(301) }).success).toBe(
      false,
    );
  });
});
