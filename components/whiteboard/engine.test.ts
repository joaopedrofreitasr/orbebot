import { describe, expect, it } from "vitest";
import {
  actionDuration,
  applyAction,
  buildBoard,
  DURATIONS,
  EMPTY_BOARD,
  formatNumber,
  writeDuration,
  type LineItem,
  type PlotItem,
  type TriangleItem,
} from "./engine";
import { plotGeometry, triangleGeometry } from "./geometry";
import { SAMPLE_LESSONS } from "./sample-lessons";
import type { LessonScript } from "./schema";

const script: LessonScript = {
  title: "Teste",
  plan: [],
  steps: [
    { say: "um", do: [{ type: "write", latex: "2x + [[3]] = 11" }] },
    {
      say: "dois",
      do: [
        { type: "highlight", target: "3", color: "coral" },
        { type: "annotate", text: "tira 3" },
      ],
    },
    {
      say: "três",
      do: [
        { type: "write", latex: "[[3]] - [[3]]" },
        { type: "strike", target: "3" },
      ],
    },
    {
      say: "quatro",
      do: [{ type: "clear" }, { type: "plot", fn: "x^2" }, { type: "point", x: 1, y: 1 }],
    },
    {
      say: "cinco",
      do: [
        { type: "triangle", a: 3, b: 4 },
        { type: "label", target: "c", text: "5" },
      ],
    },
  ],
};

function line(state: ReturnType<typeof buildBoard>, i: number): LineItem {
  const item = state.items[i];
  if (item?.kind !== "line") throw new Error("não é linha");
  return item;
}

describe("buildBoard (modo instantâneo)", () => {
  it("passo 0 = lousa vazia", () => {
    expect(buildBoard(script, 0).items).toEqual([]);
  });

  it("reconstrói o estado até o passo N, sem animação", () => {
    const s = buildBoard(script, 2);
    expect(s.items).toHaveLength(1);
    const l = line(s, 0);
    expect(l.animated).toBe(false);
    expect(l.marks[1]).toEqual({ color: "coral", struck: false });
    expect(l.notes.map((n) => n.text)).toEqual(["tira 3"]);
    expect(s.warnings).toEqual([]);
  });

  it("destaca/risca a ocorrência mais recente do termo", () => {
    const s = buildBoard(script, 3);
    expect(line(s, 0).marks[1]?.struck).toBe(false);
    const l2 = line(s, 1);
    // segmentos: [3], " - ", [3] -> o último é o índice 2
    expect(l2.marks[2]?.struck).toBe(true);
    expect(l2.marks[0]).toBeUndefined();
  });

  it("clear apaga tudo e os ids continuam crescendo", () => {
    const s = buildBoard(script, 4);
    expect(s.items).toHaveLength(1);
    const plot = s.items[0] as PlotItem;
    expect(plot.kind).toBe("plot");
    expect(plot.bounds).toEqual({ xmin: -5, xmax: 5, ymin: -5, ymax: 5 });
    expect(plot.points[0]).toMatchObject({ x: 1, y: 1, text: "(1, 1)" });
    expect(plot.id).toBeGreaterThan(3);
  });

  it("label troca o rótulo do triângulo e marca como trocado", () => {
    const s = buildBoard(script, 5);
    const tri = s.items[1] as TriangleItem;
    expect(tri.labels).toEqual({ a: "a", b: "b", c: "5" });
    expect(tri.changed).toEqual({ a: false, b: false, c: true });
  });

  it("é determinístico (mesmos ids) e limita N ao tamanho do roteiro", () => {
    expect(buildBoard(script, 5)).toEqual(buildBoard(script, 99));
    expect(buildBoard(script, -1)).toEqual(EMPTY_BOARD);
  });

  it("as 4 aulas de exemplo rodam até o fim sem avisos", () => {
    for (const lesson of SAMPLE_LESSONS) {
      const s = buildBoard(lesson.script, lesson.script.steps.length);
      expect(s.warnings, lesson.id).toEqual([]);
      expect(s.items.length, lesson.id).toBeGreaterThan(0);
    }
  });
});

describe("applyAction", () => {
  it("marca itens criados durante a explicação como animados", () => {
    const s = applyAction(EMPTY_BOARD, { type: "write", latex: "x" }, { animated: true });
    expect(line(s, 0).animated).toBe(true);
  });

  it("não altera o estado anterior (imutável)", () => {
    const s1 = applyAction(EMPTY_BOARD, { type: "write", latex: "[[a]]" }, { animated: false });
    const s2 = applyAction(s1, { type: "highlight", target: "a" }, { animated: false });
    expect(line(s1, 0).marks).toEqual({});
    expect(line(s2, 0).marks[0]).toEqual({ color: "amber", struck: false });
  });

  it("gera aviso (sem quebrar) quando o alvo não existe", () => {
    const s = applyAction(EMPTY_BOARD, { type: "strike", target: "y" }, { animated: false });
    expect(s.warnings).toHaveLength(1);
    expect(
      applyAction(EMPTY_BOARD, { type: "point", x: 0, y: 0 }, { animated: false }).warnings,
    ).toHaveLength(1);
    expect(
      applyAction(EMPTY_BOARD, { type: "label", target: "a", text: "3" }, { animated: false })
        .warnings,
    ).toHaveLength(1);
    expect(
      applyAction(EMPTY_BOARD, { type: "annotate", text: "oi" }, { animated: false }).warnings,
    ).toHaveLength(1);
  });
});

describe("tempos e formatação", () => {
  it("formatNumber usa vírgula e sinal de menos", () => {
    expect(formatNumber(-2.5)).toBe("−2,5");
    expect(formatNumber(3)).toBe("3");
  });

  it("escrita cresce com o tamanho e tem teto", () => {
    expect(writeDuration("x")).toBeLessThan(writeDuration("2x + 3 = 11"));
    expect(writeDuration("x".repeat(500))).toBe(3600);
  });

  it("pause usa ms ou o padrão", () => {
    expect(actionDuration({ type: "pause", ms: 1200 })).toBe(1200);
    expect(actionDuration({ type: "pause" })).toBe(800);
  });
});

describe("geometria", () => {
  it("o gráfico levanta a caneta fora do domínio", () => {
    const g = plotGeometry("sqrt(x)", { xmin: -5, xmax: 5, ymin: -5, ymax: 5 });
    expect(g.ok).toBe(true);
    expect(g.path.startsWith("M")).toBe(true);
    expect(g.path.match(/M/g)).toHaveLength(1);
    expect(g.axes).toHaveLength(2);
  });

  it("1/x gera dois trechos", () => {
    const g = plotGeometry("1/x", { xmin: -5, xmax: 5, ymin: -5, ymax: 5 });
    expect((g.path.match(/M/g) ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it("triângulo: ângulo reto em A, catetos proporcionais", () => {
    const g = triangleGeometry(3, 4);
    expect(g.A.y).toBe(g.B.y);
    expect(g.A.x).toBe(g.C.x);
    expect((g.B.x - g.A.x) / (g.A.y - g.C.y)).toBeCloseTo(4 / 3);
  });
});

describe("colunas da lousa (layout do design)", () => {
  it("título no topo, explicação à esquerda e exemplo à direita; clear volta ao começo", () => {
    let s = EMPTY_BOARD;
    const run = (a: Parameters<typeof applyAction>[1]) => {
      s = applyAction(s, a, { animated: false });
    };
    run({ type: "title", text: "Bhaskara" });
    run({ type: "text", text: "Forma $ax^2 + bx + c = 0$." });
    run({ type: "write", latex: "x = 1", emphasis: true });
    run({ type: "example", text: "Resolva $x - 1 = 0$." });
    run({ type: "write", latex: "x = 1" });
    expect(s.title?.text).toBe("Bhaskara");
    expect(s.items.map((i) => i.zone)).toEqual(["explain", "explain", "example", "example"]);
    expect(s.items[2]).toMatchObject({ kind: "text", role: "example" });
    run({ type: "clear" });
    expect(s.title).toBeNull();
    expect(s.zone).toBe("explain");
    expect(s.items).toEqual([]);
  });

  it("o apagador leva mais tempo que o antigo sumiço", () => {
    expect(DURATIONS.clear).toBeGreaterThanOrEqual(1200);
  });
});
