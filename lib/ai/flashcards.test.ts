import { describe, expect, it, vi } from "vitest";
import { AiError, type CallInput, type CallResult } from "./client";
import {
  generateFlashcards,
  parseFlashcards,
  wrongCards,
  type Flashcard,
  type FlashcardsDeps,
} from "./flashcards";

const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };

const good: Flashcard[] = [
  { front: "Qual é a fórmula do discriminante?", back: "$\\Delta = b^2 - 4ac$" },
  { front: "Quanto é $\\Delta$ para $x^2 - 5x + 6 = 0$?", back: "$\\Delta = 25 - 24 = 1$" },
  { front: "Quando há duas raízes reais diferentes?", back: "Quando $\\Delta > 0$." },
  { front: "Raízes de $x^2 - 5x + 6 = 0$?", back: "$x = 2$ e $x = 3$, porque $2 + 3 = 5$." },
  { front: "Quanto é $3^2$?", back: "$3^2 = 9$" },
  { front: "O que é o coeficiente $a$?", back: "O número que multiplica $x^2$." },
  { front: "Pode ter $a = 0$?", back: "Não: aí a equação vira do 1º grau." },
  { front: "Fórmula de Bhaskara?", back: "$x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$" },
  { front: "Quanto é $\\sqrt{16}$?", back: "$\\sqrt{16} = 4$" },
  { front: "Soma das raízes?", back: "$-\\frac{b}{a}$" },
  { front: "Produto das raízes?", back: "$\\frac{c}{a}$" },
  { front: "Se $\\Delta < 0$?", back: "Não há raízes reais." },
];

function reply(body: unknown): CallResult {
  return { text: JSON.stringify(body), model: "claude-haiku-5-5", usage };
}

function deps(replies: Array<CallResult | Error>) {
  const calls: CallInput[] = [];
  const record = vi.fn<FlashcardsDeps["record"]>(async () => {});
  const call = vi.fn(async (input: CallInput) => {
    calls.push(structuredClone(input));
    const next = replies.shift();
    if (!next) throw new Error("sem resposta");
    if (next instanceof Error) throw next;
    return next;
  });
  return { calls, record, deps: { call, record } satisfies FlashcardsDeps };
}

const req = { topic: "equação do 2º grau", grade: 1 as const };

describe("wrongCards", () => {
  it("aceita cartões com contas certas e fórmulas simbólicas", () => {
    expect(wrongCards(good)).toEqual([]);
  });

  it("aponta o cartão com conta errada", () => {
    const bad = [...good];
    bad[4] = { front: "Quanto é $3^2$?", back: "$3^2 = 6$" };
    expect(wrongCards(bad)).toEqual([4]);
  });
});

describe("parseFlashcards", () => {
  it("lê JSON com cercas de código", () => {
    const text = "```json\n" + JSON.stringify({ status: "ok", message: "", cards: good }) + "\n```";
    const parsed = parseFlashcards(text);
    expect("error" in parsed).toBe(false);
  });

  it("recusa baralho pequeno demais", () => {
    const parsed = parseFlashcards(
      JSON.stringify({ status: "ok", message: "", cards: good.slice(0, 3) }),
    );
    expect("error" in parsed).toBe(true);
  });
});

describe("generateFlashcards", () => {
  it("devolve os cartões e grava o uso", async () => {
    const d = deps([reply({ status: "ok", message: "", cards: good })]);
    const result = await generateFlashcards(req, "claude-haiku-5-5", d.deps);
    expect(result).toMatchObject({ ok: true, status: "ok" });
    expect(d.record).toHaveBeenCalledTimes(1);
    expect(d.calls[0]?.jsonSchema).toBeDefined();
    // O tema vai marcado como dado.
    expect(d.calls[0]?.messages[0]?.content).toContain('"""equação do 2º grau"""');
  });

  it("pede para refazer quando uma conta está errada", async () => {
    const bad = [...good];
    bad[4] = { front: "Quanto é $3^2$?", back: "$3^2 = 6$" };
    const d = deps([
      reply({ status: "ok", message: "", cards: bad }),
      reply({ status: "ok", message: "", cards: good }),
    ]);
    const result = await generateFlashcards(req, "claude-haiku-5-5", d.deps);
    expect(result).toMatchObject({ ok: true, status: "ok" });
    expect(d.calls[1]?.messages.at(-1)?.content).toContain("cartões 5");
  });

  it("fica com os cartões certos se errar duas vezes", async () => {
    const bad = [...good];
    bad[4] = { front: "Quanto é $3^2$?", back: "$3^2 = 6$" };
    const d = deps([
      reply({ status: "ok", message: "", cards: bad }),
      reply({ status: "ok", message: "", cards: bad }),
    ]);
    const result = await generateFlashcards(req, "claude-haiku-5-5", d.deps);
    expect(result.ok && result.status === "ok" ? result.cards.length : 0).toBe(good.length - 1);
  });

  it("devolve off_topic sem tentar de novo", async () => {
    const d = deps([reply({ status: "off_topic", message: "Vamos de matemática?", cards: [] })]);
    const result = await generateFlashcards(req, "claude-haiku-5-5", d.deps);
    expect(result).toEqual({ ok: true, status: "off_topic", message: "Vamos de matemática?" });
    expect(d.calls).toHaveLength(1);
  });

  it("falha com 'invalid' depois de duas respostas inválidas", async () => {
    const d = deps([reply({ nada: 1 }), reply({ nada: 2 })]);
    expect(await generateFlashcards(req, "claude-haiku-5-5", d.deps)).toEqual({
      ok: false,
      code: "invalid",
    });
  });

  it("repassa o erro da API", async () => {
    const d = deps([new AiError("overloaded", "ocupado")]);
    expect(await generateFlashcards(req, "claude-haiku-5-5", d.deps)).toEqual({
      ok: false,
      code: "overloaded",
    });
  });
});
