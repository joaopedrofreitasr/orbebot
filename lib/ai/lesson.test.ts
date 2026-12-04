import { describe, expect, it, vi } from "vitest";
import { SAMPLE_LESSONS } from "@/components/whiteboard/sample-lessons";
import { AiError, type CallInput, type CallResult } from "./client";
import { generateLesson, lessonRequestHash, normalizeTopic, type GenerateDeps } from "./lesson";
import { parseLessonResponse } from "./lesson-format";

const sample = SAMPLE_LESSONS.find((l) => l.id === "linear")?.script;
if (!sample) throw new Error("sem aula");
// Roteiro gerado termina com o exercício do aluno escrito na lousa.
const linear = {
  ...sample,
  steps: [
    ...sample.steps,
    {
      say: "Sua vez: resolva três x menos cinco igual a dez.",
      plan_index: sample.plan.length - 1,
      do: [
        { type: "clear" as const },
        { type: "title" as const, text: "Sua vez" },
        { type: "example" as const, text: "Resolva: 3x - 5 = 10" },
      ],
    },
  ],
};

const goodCheck = {
  variable: "x",
  solutions: [4],
  values: [],
  final: { kind: "solve", latex: "2x + 3 = 11", value: null },
};
const usage = { inputTokens: 100, outputTokens: 50, cacheReadTokens: 0, cacheWriteTokens: 0 };

function reply(body: unknown): CallResult {
  return { text: JSON.stringify(body), model: "claude-sonnet-5-5", usage };
}

function deps(replies: Array<CallResult | Error>) {
  const calls: CallInput[] = [];
  const record = vi.fn<GenerateDeps["record"]>(async () => {});
  const call = vi.fn(async (input: CallInput) => {
    calls.push(structuredClone(input));
    const next = replies.shift();
    if (!next) throw new Error("sem resposta");
    if (next instanceof Error) throw next;
    return next;
  });
  return { calls, record, d: { call, record } satisfies GenerateDeps };
}

const req = { topic: "Equação do 1º grau", grade: 1 } as const;

describe("generateLesson", () => {
  it("aula correta na primeira tentativa", async () => {
    const { d, record, calls } = deps([reply({ status: "ok", ...linear, check: goodCheck })]);
    const r = await generateLesson(req, "claude-sonnet-5-5", d);
    expect(r).toMatchObject({ ok: true, status: "ok", attempts: 1 });
    expect(record).toHaveBeenCalledTimes(1);
    // Sem saída estruturada (a API recusa o schema da lousa: grande demais)
    expect(calls[0]?.jsonSchema).toBeUndefined();
    expect(calls[0]?.messages[0]?.content).toContain('"""Equação do 1º grau"""');
  });

  it("aula do catálogo com duração: pede a faixa de passos e não muda o cache antigo", async () => {
    const { d, calls } = deps([reply({ status: "ok", ...linear, check: goodCheck })]);
    await generateLesson({ ...req, length: "long" }, "claude-sonnet-5-5", d);
    expect(calls[0]?.messages[0]?.content).toContain("de 24 a 32 passos");
    expect(calls[0]?.maxTokens).toBe(24_000);
    expect(lessonRequestHash({ ...req, length: "long" })).not.toBe(lessonRequestHash(req));
    expect(lessonRequestHash({ ...req, length: undefined })).toBe(lessonRequestHash(req));
  });

  it("conta errada: refaz uma vez explicando o erro", async () => {
    const wrong = structuredClone(linear);
    wrong.steps[3] = { say: "Errado.", plan_index: 1, do: [{ type: "write", latex: "2x = 9" }] };
    const { d, record, calls } = deps([
      reply({ status: "ok", ...wrong, check: goodCheck }),
      reply({ status: "ok", ...linear, check: goodCheck }),
    ]);
    const r = await generateLesson(req, "claude-sonnet-5-5", d);
    expect(r).toMatchObject({ ok: true, attempts: 2 });
    expect(record).toHaveBeenCalledTimes(2);
    const retry = calls[1]?.messages ?? [];
    expect(retry).toHaveLength(3);
    expect(retry[2]?.content).toContain("2x = 9");
  });

  it("falha três vezes: erro (não devolve aula não conferida)", async () => {
    const bad = reply({ status: "ok", title: "x", plan: [], steps: [], check: goodCheck });
    const { d } = deps([bad, bad, bad]);
    const r = await generateLesson(req, "claude-sonnet-5-5", d);
    expect(r).toMatchObject({ ok: false, code: "invalid" });
  });

  it("fora do tema", async () => {
    const { d } = deps([
      reply({
        status: "off_topic",
        title: "Vamos de matemática?",
        plan: [],
        steps: [{ say: "Eu só dou aulas de matemática. Que tal equações?", plan_index: 0, do: [] }],
        check: {
          variable: null,
          solutions: [],
          values: [],
          final: { kind: "none", latex: "", value: null },
        },
      }),
    ]);
    const r = await generateLesson(req, "claude-sonnet-5-5", d);
    expect(r).toMatchObject({ ok: true, status: "off_topic" });
  });

  it("erro da API vira código amigável", async () => {
    const { d } = deps([new AiError("rate_limited", "x")]);
    const r = await generateLesson(req, "claude-sonnet-5-5", d);
    expect(r).toMatchObject({ ok: false, code: "rate_limited" });
  });
});

describe("cache do pedido", () => {
  it("normaliza o tema", () => {
    expect(normalizeTopic("  Equação   do 2º GRAU! ")).toBe("equacao do 2o grau");
  });

  it("mesmo pedido = mesmo hash; ano diferente = outro hash", () => {
    const a = lessonRequestHash({ topic: "Equação do 2º grau", grade: 1 });
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(lessonRequestHash({ topic: "equacao do 2º grau.", grade: 1 })).toBe(a);
    expect(lessonRequestHash({ topic: "Equação do 2º grau", grade: 2 })).not.toBe(a);
  });
});

describe("parseLessonResponse", () => {
  it("JSON quebrado", () => {
    expect(parseLessonResponse("{")).toEqual({
      ok: false,
      errors: ["A resposta não é um JSON válido."],
    });
  });

  it("check inválido", () => {
    const r = parseLessonResponse(
      JSON.stringify({ status: "ok", ...linear, check: { variable: 3 } }),
    );
    expect(r.ok).toBe(false);
  });
});

describe("normalizeFigures", () => {
  it("converte a figura achatada da saída estruturada para o formato da lousa", async () => {
    const { normalizeFigures } = await import("./lesson-format");
    const steps = normalizeFigures([
      {
        say: "s",
        plan_index: 0,
        do: [
          {
            type: "figure",
            kind: "pyramid",
            measures: [
              { name: "n", value: 4 },
              { name: "side", value: 6 },
              { name: "height", value: 4 },
            ],
            labels: [{ element: "apothem", text: "5" }],
          },
          { type: "reveal", element: "height", text: "", color: "mint" },
          { type: "write", latex: "1 + 1 = 2" },
        ],
      },
    ]);
    expect(steps).toEqual([
      {
        say: "s",
        plan_index: 0,
        do: [
          { type: "figure", kind: "pyramid", n: 4, side: 6, height: 4, labels: { apothem: "5" } },
          { type: "reveal", element: "height", color: "mint" },
          { type: "write", latex: "1 + 1 = 2" },
        ],
      },
    ]);
  });
});

describe("normalizeFigures com exemplo", () => {
  it("tira o enunciado vazio do exemplo e mantém o preenchido", async () => {
    const { normalizeFigures } = await import("./lesson-format");
    expect(
      normalizeFigures([
        {
          say: "s",
          do: [
            { type: "example", text: "" },
            { type: "example", text: "Resolva $x = 1$." },
          ],
        },
      ]),
    ).toEqual([
      { say: "s", do: [{ type: "example" }, { type: "example", text: "Resolva $x = 1$." }] },
    ]);
  });
});

describe("extractJson", () => {
  it("tira cercas de código e frases em volta do JSON", async () => {
    const { extractJson } = await import("./lesson-format");
    expect(extractJson('```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(extractJson('Aqui está: {"a":{"b":2}} pronto')).toBe('{"a":{"b":2}}');
    expect(extractJson("sem json")).toBe("sem json");
  });
});

describe("exercício final na lousa", () => {
  it("recusa roteiro cujo exercício final não está escrito", async () => {
    const { parseLessonResponse } = await import("./lesson-format");
    const r = parseLessonResponse(JSON.stringify({ status: "ok", ...sample, check: goodCheck }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toContain("Sua vez");
    const ok = parseLessonResponse(JSON.stringify({ status: "ok", ...linear, check: goodCheck }));
    expect(ok.ok).toBe(true);
  });
});
