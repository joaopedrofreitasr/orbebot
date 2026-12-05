import { describe, expect, it, vi } from "vitest";
import { AiError, type CallInput, type CallResult } from "./client";
import {
  checkQuestion,
  decimalPoint,
  generateQuestions,
  sameSet,
  type GeneratedQuestion,
  type QuestionsDeps,
} from "./questions";

const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };

const roots: GeneratedQuestion = {
  statement: "Quais são as raízes de $x^2 - 2x - 3 = 0$?",
  options: ["$x = 1$ e $x = -3$", "$x = 3$ e $x = -1$", "$x = 5$ e $x = -3$", "$x = 2$ e $x = 3$"],
  correct: 1,
  explanation:
    "$\\Delta = (-2)^2 - 4 \\cdot 1 \\cdot (-3) = 16$\n$x = \\frac{2 \\pm 4}{2}$\nEntão $x = 3$ ou $x = -1$.",
  check: {
    variable: "x",
    solutions: [3, -1],
    equation: "x^2 - 2x - 3 = 0",
    answer: "",
    option_values: [
      [1, -3],
      [3, -1],
      [5, -3],
      [2, 3],
    ],
  },
};

const percent: GeneratedQuestion = {
  statement: "Uma camiseta de R$ 50 tem 20% de desconto. Quanto ela passa a custar?",
  options: ["R$ 30", "R$ 40", "R$ 45", "R$ 10"],
  correct: 1,
  explanation: "O desconto é $0,2 \\cdot 50 = 10$.\nO preço fica $50 - 10 = 40$.",
  check: {
    variable: null,
    solutions: [],
    equation: "",
    answer: "50 - 0.2 \\cdot 50",
    option_values: [[30], [40], [45], [10]],
  },
};

const many = (n: number) =>
  Array.from({ length: n }, (_, i) => (i % 2 ? percent : roots)).map((q, i) => ({
    ...q,
    statement: `${q.statement} (${i + 1})`,
  }));

describe("sameSet", () => {
  it("ignora a ordem", () => {
    expect(sameSet([3, -1], [-1, 3])).toBe(true);
    expect(sameSet([3], [3, -1])).toBe(false);
  });
});

describe("checkQuestion", () => {
  it("aceita gabaritos certos", () => {
    expect(checkQuestion(roots)).toBeNull();
    expect(checkQuestion(percent)).toBeNull();
  });

  it("recusa gabarito marcado na alternativa errada", () => {
    expect(checkQuestion({ ...roots, correct: 0 })).toMatch(/soluções/);
  });

  it("recusa soluções que não satisfazem a equação", () => {
    const bad = {
      ...roots,
      options: ["$x = 1$", "$x = 3$ e $x = 1$", "$x = 5$", "$x = 2$"],
      check: { ...roots.check, solutions: [3, 1], option_values: [[1], [3, 1], [5], [2]] },
    };
    expect(checkQuestion(bad)).not.toBeNull();
  });

  it("recusa conta errada no valor", () => {
    expect(
      checkQuestion({ ...percent, check: { ...percent.check, answer: "50 - 0.3 \\cdot 50" } }),
    ).not.toBeNull();
  });

  it("recusa conta errada na explicação", () => {
    expect(
      checkQuestion({ ...percent, explanation: "O preço fica $50 - 10 = 45$." }),
    ).not.toBeNull();
  });

  it("recusa duas alternativas certas", () => {
    const twin = {
      ...percent,
      options: ["R$ 40,00", "R$ 40", "R$ 45", "R$ 10"],
      check: { ...percent.check, option_values: [[40], [40], [45], [10]] },
    };
    expect(checkQuestion(twin)).toMatch(/também está certa/);
  });

  it("aceita questão conceitual sem números", () => {
    const concept: GeneratedQuestion = {
      statement: "O que indica um discriminante negativo?",
      options: ["Duas raízes reais", "Uma raiz real", "Nenhuma raiz real", "Infinitas raízes"],
      correct: 2,
      explanation: "Com $\\Delta < 0$ não existe raiz quadrada real de $\\Delta$.",
      check: {
        variable: null,
        solutions: [],
        equation: "",
        answer: "",
        option_values: [[], [], [], []],
      },
    };
    expect(checkQuestion(concept)).toBeNull();
  });
});

function reply(body: unknown): CallResult {
  return { text: JSON.stringify(body), model: "claude-haiku-5-5", usage };
}

function deps(replies: Array<CallResult | Error>) {
  const calls: CallInput[] = [];
  const record = vi.fn<QuestionsDeps["record"]>(async () => {});
  const call = vi.fn(async (input: CallInput) => {
    calls.push(structuredClone(input));
    const next = replies.shift();
    if (!next) throw new Error("sem resposta");
    if (next instanceof Error) throw next;
    return next;
  });
  return { calls, record, deps: { call, record } satisfies QuestionsDeps };
}

const req = { topic: "equação do 2º grau", level: "medium" as const, grade: 1 as const };

describe("generateQuestions", () => {
  it("devolve as questões conferidas e grava o uso", async () => {
    const d = deps([reply({ status: "ok", message: "", questions: many(8) })]);
    const r = await generateQuestions(req, "claude-haiku-5-5", d.deps);
    expect(r.ok && r.status === "ok" ? r.questions.length : 0).toBe(8);
    expect(d.record).toHaveBeenCalledTimes(1);
    expect(d.calls[0]?.messages[0]?.content).toContain("Nível: médio");
  });

  it("pede para refazer quando um gabarito falha", async () => {
    const bad = many(8);
    bad[2] = { ...roots, correct: 0 };
    const d = deps([
      reply({ status: "ok", message: "", questions: bad }),
      reply({ status: "ok", message: "", questions: many(8) }),
    ]);
    const r = await generateQuestions(req, "claude-haiku-5-5", d.deps);
    expect(r).toMatchObject({ ok: true, status: "ok" });
    expect(d.calls[1]?.messages.at(-1)?.content).toContain("questão 3");
  });

  it("fica com as questões certas se errar duas vezes", async () => {
    const bad = many(8);
    bad[2] = { ...roots, correct: 0 };
    const d = deps([
      reply({ status: "ok", message: "", questions: bad }),
      reply({ status: "ok", message: "", questions: bad }),
    ]);
    const r = await generateQuestions(req, "claude-haiku-5-5", d.deps);
    expect(r.ok && r.status === "ok" ? r.questions.length : 0).toBe(7);
  });

  it("off_topic sem nova tentativa", async () => {
    const d = deps([
      reply({ status: "off_topic", message: "Vamos de matemática?", questions: [] }),
    ]);
    expect(await generateQuestions(req, "claude-haiku-5-5", d.deps)).toEqual({
      ok: true,
      status: "off_topic",
      message: "Vamos de matemática?",
    });
  });

  it("falha depois de duas respostas inválidas", async () => {
    const d = deps([reply({ x: 1 }), reply({ x: 2 })]);
    expect(await generateQuestions(req, "claude-haiku-5-5", d.deps)).toEqual({
      ok: false,
      code: "invalid",
    });
  });

  it("repassa o erro da API", async () => {
    const d = deps([new AiError("rate_limited", "limite")]);
    expect(await generateQuestions(req, "claude-haiku-5-5", d.deps)).toEqual({
      ok: false,
      code: "rate_limited",
    });
  });
});

describe("decimalPoint", () => {
  it("troca vírgula decimal por ponto, mas não separa listas", () => {
    expect(decimalPoint("$0,2 \\cdot 50$ e $1{,}5$")).toBe("$0.2 \\cdot 50$ e $1.5$");
    expect(decimalPoint("$x = 1, y = 2$")).toBe("$x = 1, y = 2$");
  });
});
