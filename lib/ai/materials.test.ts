import { describe, expect, it, vi } from "vitest";
import type { CallInput, CallResult } from "./client";
import {
  checkExercise,
  checkTexts,
  generateMaterial,
  judgeMaterial,
  type MaterialsDeps,
} from "./materials";

const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };

const summary = {
  title: "Porcentagem",
  intro: "Porcentagem é uma razão com denominador 100.",
  sections: [
    { heading: "O que é", points: ["$20\\% = \\frac{20}{100} = 0{,}2$"] },
    { heading: "Exemplo", points: ["20% de 50: $0{,}2 \\cdot 50 = 10$"] },
  ],
  formulas: [{ latex: "p\\% \\cdot V = \\frac{p}{100} \\cdot V", meaning: "p por cento de V" }],
  tips: ["Desconto de 20% é pagar 80%."],
};

const exercise = (n: number) => ({
  statement: `Resolva $2x + ${n} = ${n + 6}$.`,
  hint: "Qual operação desfaz a soma?",
  answer: "$x = 3$",
  solution: `$2x = ${n + 6} - ${n} = 6$\n$x = 3$`,
  check: {
    variable: "x",
    solutions: [3],
    equation: `2x + ${n} = ${n + 6}`,
    answer: "",
    answer_values: [3],
  },
});

describe("judgeMaterial", () => {
  it("aceita resumo com contas certas", () => {
    expect(judgeMaterial("summary", JSON.stringify(summary)).kind).toBe("ok");
  });

  it("pede para refazer resumo com conta errada", () => {
    const bad = {
      ...summary,
      sections: [summary.sections[0], { heading: "Exemplo", points: ["$0{,}2 \\cdot 50 = 12$"] }],
    };
    expect(judgeMaterial("summary", JSON.stringify(bad)).kind).toBe("retry");
  });

  it("aceita mapa mental", () => {
    const map = {
      title: "Funções",
      center: "Função afim",
      branches: [
        { label: "Lei", children: ["$f(x) = ax + b$"] },
        { label: "Gráfico", children: ["Uma reta"] },
        { label: "Zero", children: ["$x = -\\frac{b}{a}$"] },
      ],
    };
    expect(judgeMaterial("topic_map", JSON.stringify(map)).kind).toBe("ok");
  });

  it("tira o bloco de conferência da lista guardada", () => {
    const list = { title: "Lista", exercises: [1, 2, 3, 4].map(exercise) };
    const v = judgeMaterial("exercise_list", JSON.stringify(list));
    expect(v.kind).toBe("ok");
    if (v.kind === "ok" && v.material.kind === "exercise_list") {
      expect(v.material.content.exercises[0]).not.toHaveProperty("check");
    }
  });

  it("reconhece off_topic", () => {
    expect(
      judgeMaterial("summary", '{"status":"off_topic","message":"Vamos de matemática?"}'),
    ).toEqual({ kind: "off_topic", message: "Vamos de matemática?" });
  });
});

describe("checkExercise", () => {
  it("recusa resposta que não é a solução", () => {
    const e = exercise(1);
    expect(checkExercise({ ...e, check: { ...e.check, answer_values: [4] } })).not.toBeNull();
  });
  it("recusa solução que não satisfaz a equação", () => {
    const e = exercise(1);
    expect(
      checkExercise({ ...e, check: { ...e.check, solutions: [4], answer_values: [4] } }),
    ).not.toBeNull();
  });
});

describe("generateMaterial", () => {
  function deps(texts: string[]) {
    const calls: CallInput[] = [];
    const record = vi.fn<MaterialsDeps["record"]>(async () => {});
    const call = vi.fn(async (input: CallInput): Promise<CallResult> => {
      calls.push(structuredClone(input));
      const text = texts.shift();
      if (text === undefined) throw new Error("sem resposta");
      return { text, model: "claude-sonnet-5-5", usage };
    });
    return { calls, record, deps: { call, record } };
  }
  const req = {
    kind: "summary" as const,
    topic: "porcentagem",
    grade: 1 as const,
    style: "everyday" as const,
  };

  it("refaz uma vez e devolve o material", async () => {
    const d = deps(["não é json", JSON.stringify(summary)]);
    const r = await generateMaterial(req, "claude-sonnet-5-5", d.deps);
    expect(r).toMatchObject({ ok: true, status: "ok" });
    expect(d.record).toHaveBeenCalledTimes(2);
    expect(d.calls[0]?.messages[0]?.content).toContain("exemplos do dia a dia");
  });

  it("fica com os exercícios certos se a lista errar duas vezes", async () => {
    const list = { title: "Lista", exercises: [1, 2, 3, 4, 5].map(exercise) };
    const bad = structuredClone(list);
    const first = bad.exercises[0];
    if (first) first.check.answer_values = [4];
    const d = deps([JSON.stringify(bad), JSON.stringify(bad)]);
    const r = await generateMaterial({ ...req, kind: "exercise_list" }, "m", d.deps);
    expect(
      r.ok && r.status === "ok" && r.material.kind === "exercise_list"
        ? r.material.content.exercises.length
        : 0,
    ).toBe(4);
  });

  it("falha depois de duas respostas inválidas", async () => {
    const d = deps(["{}", "{}"]);
    expect(await generateMaterial(req, "m", d.deps)).toEqual({ ok: false, code: "invalid" });
  });
});

describe("contradições declaradas", () => {
  it("aceita 0 = 3 quando a frase diz que é absurdo (sistema impossível)", () => {
    expect(
      checkTexts(["Somando, chegamos a $0 = 3$, um absurdo: o sistema é impossível (SI)."]),
    ).toEqual([]);
    expect(checkTexts(["Classificação: SPD, SPI ($0 = 0$) e SI ($0 = 3$)."])).toEqual([]);
  });

  it("continua recusando conta errada sem aviso, ou com letras", () => {
    expect(checkTexts(["Somando, chegamos a $0 = 3$."])).not.toEqual([]);
    expect(
      checkTexts(["O sistema é impossível, mas aqui $x + 1 = 4$."], {
        variable: "x",
        solutions: [2],
        values: [],
        final: { kind: "none", latex: "", value: null },
      }),
    ).not.toEqual([]);
  });
});
