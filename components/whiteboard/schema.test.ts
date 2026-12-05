import { describe, expect, it } from "vitest";
import { SAMPLE_LESSONS } from "./sample-lessons";
import { parseLessonScript, parseLessonScriptJson } from "./schema";

const base = {
  title: "Teste",
  plan: ["Início"],
  steps: [{ say: "Olá", plan_index: 0, do: [{ type: "write", latex: "2x + [[3]] = 11" }] }],
};

/** Clona o roteiro base aplicando mudanças no passo 1. */
function withStep(step: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return { ...base, ...extra, steps: [...base.steps, { say: "Passo 2", ...step }] };
}

function errorsOf(input: unknown): string[] {
  const r = parseLessonScript(input);
  if (r.ok) throw new Error("esperava erro, mas o roteiro foi aceito");
  return r.errors;
}

describe("roteiros válidos", () => {
  it.each(SAMPLE_LESSONS.map((l) => [l.label, l.script] as const))(
    "aula de exemplo: %s",
    (_, script) => {
      const r = parseLessonScript(script);
      expect(r.ok ? [] : r.errors).toEqual([]);
    },
  );

  it("plan é opcional", () => {
    const r = parseLessonScript({ title: "T", steps: [{ say: "Oi", do: [] }] });
    expect(r.ok && r.script.plan).toEqual([]);
  });

  it("aceita todas as ações com os campos opcionais", () => {
    const r = parseLessonScript({
      title: "Tudo",
      steps: [
        {
          say: "Todas",
          do: [
            { type: "write", latex: "[[a]] + [[b]]", emphasis: false },
            { type: "highlight", target: " a ", color: "coral" },
            { type: "strike", target: "b" },
            { type: "annotate", text: "nota" },
            { type: "plot", fn: "sin(x)", xmin: -6, xmax: 6, ymin: -2, ymax: 2 },
            { type: "point", x: 0, y: 0 },
            { type: "triangle", a: 3, b: 4 },
            { type: "label", target: "c", text: "5" },
          ],
        },
        { say: "Pausa", do: [{ type: "pause", ms: 500 }] },
        { say: "Limpa", do: [{ type: "clear" }, { type: "pause" }] },
      ],
    });
    expect(r.ok ? [] : r.errors).toEqual([]);
  });
});

describe("erros de formato", () => {
  it("JSON quebrado", () => {
    const r = parseLessonScriptJson("{ title: ");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toMatch(/^JSON inválido/);
  });

  it("sem passos", () => {
    expect(errorsOf({ title: "T", steps: [] })).toEqual([
      'Roteiro: "steps" precisa de pelo menos um passo.',
    ]);
    expect(errorsOf({ title: "T" })).toEqual(['Roteiro: falta o campo "steps".']);
    expect(errorsOf(null)[0]).toMatch(/Roteiro/);
  });

  it("falta say", () => {
    expect(errorsOf({ title: "T", steps: [{ do: [] }] })).toEqual([
      'Passo 1: falta o campo "say".',
    ]);
    expect(errorsOf({ title: "T", steps: [{ say: "   ", do: [] }] })).toEqual([
      'Passo 1: "say" não pode ficar vazio.',
    ]);
  });

  it("tipo de ação desconhecido", () => {
    const errs = errorsOf(withStep({ do: [{ type: "erase" }] }));
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(
      /^Passo 2, ação 1 \(erase\): tipo de ação desconhecido "erase"\. Use: title, text, example, write, highlight/,
    );
  });

  it("falta campo obrigatório da ação", () => {
    expect(errorsOf(withStep({ do: [{ type: "write" }] }))).toEqual([
      'Passo 2, ação 1 (write): falta o campo "latex".',
    ]);
    expect(errorsOf(withStep({ do: [{ type: "point", x: 1 }] }))).toContain(
      'Passo 2, ação 1 (point): falta o campo "y".',
    );
  });

  it("tipo errado", () => {
    expect(errorsOf(withStep({ do: [{ type: "point", x: "1", y: 0 }] }))[0]).toMatch(
      /Passo 2, ação 1 \(point\): "x" tem o tipo errado \(esperado: número\)/,
    );
  });

  it("recusa coordenadas e campos extras (o front decide o layout)", () => {
    expect(errorsOf(withStep({ do: [{ type: "write", latex: "x", x: 10, y: 20 }] }))).toEqual([
      'Passo 2, ação 1 (write): campo não permitido: "x", "y" (a lousa decide o layout).',
    ]);
  });

  it("cor inválida", () => {
    expect(
      errorsOf(withStep({ do: [{ type: "highlight", target: "3", color: "pink" }] }))[0],
    ).toMatch(/cor inválida\. Use: amber, coral, mint/);
  });

  it("marca sem par", () => {
    expect(errorsOf(withStep({ do: [{ type: "write", latex: "2x + [[3 = 11" }] }))[0]).toMatch(
      /"latex" tem \[\[ ou \]\] sem par/,
    );
  });

  it("limites de tamanho", () => {
    expect(errorsOf(withStep({ say: "x".repeat(401), do: [] }))[0]).toMatch(
      /"say" passa de 400 caracteres/,
    );
    const many = Array.from({ length: 11 }, () => ({ type: "pause" }));
    expect(errorsOf(withStep({ do: many }))[0]).toMatch(/no máximo 10 ações/);
    expect(errorsOf(withStep({ do: [{ type: "pause", ms: 60000 }] }))[0]).toMatch(
      /"ms" é grande demais/,
    );
  });
});

describe("plot", () => {
  it("função insegura ou inválida vira erro claro", () => {
    expect(errorsOf(withStep({ do: [{ type: "plot", fn: "alert(1)" }] }))).toEqual([
      'Passo 2, ação 1 (plot): função do gráfico inválida: Termo não permitido na função: "alert".',
    ]);
    expect(errorsOf(withStep({ do: [{ type: "plot", fn: "(x+1" }] }))[0]).toMatch(
      /Falta fechar um parêntese/,
    );
  });

  it("intervalo invertido", () => {
    expect(errorsOf(withStep({ do: [{ type: "plot", fn: "x", xmin: 3, xmax: 1 }] }))).toEqual([
      "Passo 2, ação 1 (plot): xmax precisa ser maior que xmin.",
    ]);
  });

  it("coordenada absurda", () => {
    expect(errorsOf(withStep({ do: [{ type: "plot", fn: "x", xmax: 1e9 }] }))[0]).toMatch(
      /entre −1000 e 1000/,
    );
  });
});

describe("coerência entre passos", () => {
  it("highlight/strike precisam de um termo marcado antes", () => {
    expect(errorsOf(withStep({ do: [{ type: "highlight", target: "7" }] }))).toEqual([
      'Passo 2, ação 1 (highlight): "7" não foi marcado com [[ ]] em nenhuma linha anterior.',
    ]);
    // Marcado na mesma ação seguinte não vale: precisa vir antes.
    expect(
      errorsOf(
        withStep({
          do: [
            { type: "strike", target: "y" },
            { type: "write", latex: "[[y]]" },
          ],
        }),
      ),
    ).toHaveLength(1);
  });

  it("clear apaga as marcas, o gráfico e o triângulo", () => {
    const errs = errorsOf(
      withStep({
        do: [
          { type: "plot", fn: "x" },
          { type: "triangle", a: 1, b: 1 },
          { type: "clear" },
          { type: "highlight", target: "3" },
          { type: "point", x: 0, y: 0 },
          { type: "label", target: "c", text: "1" },
        ],
      }),
    );
    expect(errs).toEqual([
      'Passo 2, ação 4 (highlight): "3" não foi marcado com [[ ]] em nenhuma linha anterior.',
      "Passo 2, ação 5 (point): precisa de um gráfico (plot) antes.",
      "Passo 2, ação 6 (label): precisa de um triângulo antes.",
    ]);
  });

  it("label só aceita a, b ou c", () => {
    expect(
      errorsOf(
        withStep({
          do: [
            { type: "triangle", a: 3, b: 4 },
            { type: "label", target: "d", text: "x" },
          ],
        }),
      )[0],
    ).toMatch(/alvo precisa ser "a", "b" ou "c"/);
  });

  it("plan_index precisa existir no plano", () => {
    expect(errorsOf(withStep({ plan_index: 3, do: [] }))).toEqual([
      'Passo 2: "plan_index" aponta para a etapa 4, mas o plano só tem 1.',
    ]);
  });
});

describe("figure e reveal", () => {
  const one = (...actions: unknown[]) =>
    parseLessonScript({ title: "T", plan: [], steps: [{ say: "s", do: actions }] });

  it("aceita figuras válidas", () => {
    expect(one({ type: "figure", kind: "pyramid", n: 4, side: 6, height: 4 }).ok).toBe(true);
    expect(one({ type: "figure", kind: "sphere", radius: 2, labels: { radius: "r" } }).ok).toBe(
      true,
    );
    expect(
      one(
        { type: "figure", kind: "cone", radius: 3, height: 4 },
        { type: "reveal", element: "slant", text: "5" },
      ).ok,
    ).toBe(true);
  });

  it("explica o que está errado", () => {
    const missing = one({ type: "figure", kind: "box", width: 2, height: 3 });
    expect(!missing.ok && missing.errors.join(" ")).toMatch(/falta a medida "depth"/);
    const extra = one({ type: "figure", kind: "circle", radius: 2, side: 3 });
    expect(!extra.ok && extra.errors.join(" ")).toMatch(/não se aplica/);
    const sides = one({ type: "figure", kind: "pyramid", n: 20, side: 2, height: 3 });
    expect(!sides.ok && sides.errors.join(" ")).toMatch(/entre 3 e 8/);
    const tri = one({ type: "figure", kind: "triangle", a: 1, b: 2, c: 5 });
    expect(!tri.ok && tri.errors.join(" ")).toMatch(/não formam um triângulo/);
    const label = one({ type: "figure", kind: "cube", side: 2, labels: { apothem: "1" } });
    expect(!label.ok && label.errors.join(" ")).toMatch(/não tem o elemento/);
    const orphan = one({ type: "reveal", element: "height" });
    expect(!orphan.ok && orphan.errors.join(" ")).toMatch(/precisa de uma figura/);
    const wrong = one(
      { type: "figure", kind: "sphere", radius: 2 },
      { type: "reveal", element: "height" },
    );
    expect(!wrong.ok && wrong.errors.join(" ")).toMatch(/não tem "height"/);
  });
});

describe("title, text e example", () => {
  const one = (...actions: unknown[]) =>
    parseLessonScript({ title: "T", plan: [], steps: [{ say: "s", do: actions }] });

  it("aceita o layout do design", () => {
    expect(
      one(
        { type: "title", text: "Bhaskara" },
        { type: "text", text: "Forma $ax^2 + bx + c = 0$, com $a \\neq 0$." },
        { type: "example", text: "Resolva $x^2 - 5x + 6 = 0$." },
        { type: "example" },
      ).ok,
    ).toBe(true);
  });

  it("recusa $ sem par, texto longo e campos extras", () => {
    const dollars = one({ type: "text", text: "Forma $ax^2 + bx" });
    expect(!dollars.ok && dollars.errors.join(" ")).toMatch(/\$ sem par/);
    expect(one({ type: "title", text: "x".repeat(61) }).ok).toBe(false);
    expect(one({ type: "text", text: "oi", x: 10 }).ok).toBe(false);
  });
});
