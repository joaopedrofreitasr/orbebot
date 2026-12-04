import { describe, expect, it } from "vitest";
import type { LessonScript } from "@/components/whiteboard/schema";
import {
  CLOSING_LINES,
  closingPath,
  closingsVersion,
  isYourTurnStep,
  pickClosing,
  withClosing,
} from "./closings";

describe("frases do Sua vez", () => {
  it("são 30, diferentes, curtas e anunciam o material preparado", () => {
    expect(CLOSING_LINES).toHaveLength(30);
    expect(new Set(CLOSING_LINES).size).toBe(30);
    for (const line of CLOSING_LINES) {
      expect(line.length).toBeLessThan(200);
      expect(line).toMatch(/exercícios/);
      expect(line).toMatch(/flashcards/);
      expect(line).toMatch(/resumo/);
    }
  });

  it("versão muda quando o texto muda e o caminho usa a versão", () => {
    expect(closingsVersion(["a"])).not.toBe(closingsVersion(["b"]));
    expect(closingPath(3)).toBe(`encerramento/${closingsVersion()}/3.mp3`);
  });

  it("sorteia uma frase da lista", () => {
    expect(pickClosing(() => 0)).toBe(CLOSING_LINES[0]);
    expect(pickClosing(() => 0.999)).toBe(CLOSING_LINES[29]);
  });
});

const script = (lastTitle: string): LessonScript => ({
  title: "Equação do 1º grau",
  plan: ["Ideia", "Exercício"],
  steps: [
    { say: "Vamos começar.", do: [{ type: "title", text: "Equação do 1º grau" }] },
    {
      say: "Agora tente resolver 2x + 3 = 11.",
      do: [
        { type: "clear" },
        { type: "title", text: lastTitle },
        { type: "example", text: "Resolva: $2x + 3 = 11$" },
      ],
    },
  ],
});

describe("withClosing", () => {
  it("troca só a fala do Sua vez e mantém o exercício na lousa", () => {
    const s = withClosing(script("Sua vez"), "frase final");
    expect(s.steps[1]?.say).toBe("frase final");
    expect(s.steps[1]?.do).toEqual(script("Sua vez").steps[1]?.do);
    expect(s.steps[0]?.say).toBe("Vamos começar.");
    expect(isYourTurnStep(s.steps[1]!)).toBe(true);
  });

  it("sem Sua vez no fim, o roteiro fica igual", () => {
    const original = script("Resumo");
    expect(withClosing(original, "frase final")).toBe(original);
  });
});
