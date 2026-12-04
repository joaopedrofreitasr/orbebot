import { describe, expect, it } from "vitest";
import { SAMPLE_LESSONS } from "@/components/whiteboard/sample-lessons";
import type { LessonScript } from "@/components/whiteboard/schema";
import { latexToExpression, latexToParts } from "./latex-to-mathjs";
import { verifyLesson, type MathCheck } from "./verify";

function sample(id: string): LessonScript {
  const l = SAMPLE_LESSONS.find((s) => s.id === id);
  if (!l) throw new Error(id);
  return l.script;
}

const none = { kind: "none", latex: "", value: null } as const;

function lesson(lines: string[]): LessonScript {
  return {
    title: "t",
    plan: [],
    steps: lines.map((latex) => ({ say: "s", do: [{ type: "write", latex }] })),
  };
}

describe("latexToParts", () => {
  it("frações, raízes, potências e multiplicação implícita", () => {
    expect(latexToExpression("\\dfrac{2x}{2}")).toBe("((2*v_x)/(2))");
    expect(latexToExpression("\\sqrt{25}")).toBe("sqrt(25)");
    expect(latexToExpression("2ab")).toBe("2*v_a*v_b");
    expect(latexToExpression("x^{2} - 4")).toBe("v_x^(2)-4");
    expect(latexToExpression("(x-2)(x-3)")).toBe("(v_x-2)*(v_x-3)");
    expect(latexToExpression("\\sqrt[3]{8}")).toBe("nthRoot(8,3)");
  });

  it("divide a linha em partes", () => {
    expect(latexToParts("9 + 16 = c^2 \\Rightarrow 25 = c^2")).toHaveLength(2);
    expect(latexToParts("x = 2 \\quad\\text{ou}\\quad x = 3")).toHaveLength(2);
    expect(latexToParts("a = 1, b = -5, c = 6")).toHaveLength(3);
    expect(latexToParts("2 \\cdot 4 + 3 = 11 \;\\checkmark")).toHaveLength(1);
  });

  it("± gera duas variantes", () => {
    const [p] = latexToParts("x = \\pm 2");
    expect(p?.variants).toEqual([
      ["v_x", "+2"],
      ["v_x", "-2"],
    ]);
  });

  it("ignora as marcas [[ ]] e aceita decimal {,}", () => {
    expect(latexToExpression("[[2{,}5]] x")).toBe("2.5*v_x");
  });

  it("recusa comandos desconhecidos", () => {
    expect(() => latexToParts("\\int x dx")).toThrow();
    expect(() => latexToParts("\\href{x}{y}")).toThrow();
  });
});

describe("verifyLesson: aulas de exemplo corretas passam", () => {
  it("equação do 1º grau", () => {
    const r = verifyLesson(sample("linear"), {
      variable: "x",
      solutions: [4],
      values: [],
      final: { kind: "solve", latex: "2x + 3 = 11", value: null },
    });
    expect(r.issues).toEqual([]);
    expect(r.stats.checked).toBeGreaterThanOrEqual(6);
  });

  it("fatoração (identidade + raízes)", () => {
    const r = verifyLesson(sample("fatoracao"), {
      variable: "x",
      solutions: [2, 3],
      values: [],
      final: { kind: "solve", latex: "x^2 - 5x + 6 = 0", value: null },
    });
    expect(r.issues).toEqual([]);
  });

  it("parábola (±)", () => {
    const r = verifyLesson(sample("parabola"), {
      variable: "x",
      solutions: [-2, 2],
      values: [],
      final: { kind: "solve", latex: "x^2 - 4 = 0", value: null },
    });
    expect(r.issues).toEqual([]);
  });

  it("Pitágoras (valores)", () => {
    const r = verifyLesson(sample("pitagoras"), {
      variable: null,
      solutions: [],
      values: [
        { name: "a", value: 3 },
        { name: "b", value: 4 },
        { name: "c", value: 5 },
      ],
      final: { kind: "value", latex: "c = \\sqrt{25}", value: 5 },
    });
    expect(r.issues).toEqual([]);
  });
});

describe("verifyLesson: erros são pegos", () => {
  const check: MathCheck = { variable: "x", solutions: [4], values: [], final: none };

  it("conta errada numa linha", () => {
    const r = verifyLesson(lesson(["2x + 3 = 11", "2x = 9"]), check);
    expect(r.ok).toBe(false);
    expect(r.issues[0]).toMatchObject({ step: 2, latex: "2x = 9" });
  });

  it("aritmética errada sem incógnita", () => {
    const r = verifyLesson(lesson(["2 \\cdot 4 + 3 = 12"]), check);
    expect(r.ok).toBe(false);
  });

  it("fatoração errada (não é identidade nem vale nas raízes)", () => {
    const r = verifyLesson(lesson(["x^2 - 5x + 6 = (x - 1)(x - 6)"]), {
      variable: "x",
      solutions: [2, 3],
      values: [],
      final: none,
    });
    expect(r.ok).toBe(false);
  });

  it("resultado final errado", () => {
    const r = verifyLesson(lesson(["x^2 - 5x + 6 = 0"]), {
      variable: "x",
      solutions: [2, 4],
      values: [],
      final: { kind: "solve", latex: "x^2 - 5x + 6 = 0", value: null },
    });
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.reason.includes("x = 4"))).toBe(true);
  });

  it("valor final errado", () => {
    const r = verifyLesson(lesson(["c = \\sqrt{25}"]), {
      variable: null,
      solutions: [],
      values: [],
      final: { kind: "value", latex: "\\sqrt{26}", value: 5 },
    });
    expect(r.ok).toBe(false);
  });

  it("fórmula geral com símbolos desconhecidos é pulada, não reprovada", () => {
    const r = verifyLesson(lesson(["ax^2 + bx + c = 0", "\\Delta = b^2 - 4ac"]), check);
    expect(r.ok).toBe(true);
    expect(r.stats.skipped).toBe(2);
  });

  it("≈ aceita arredondamento", () => {
    const r = verifyLesson(lesson(["\\sqrt{2} \\approx 1{,}41"]), check);
    expect(r.ok).toBe(true);
    expect(r.stats.checked).toBe(1);
  });

  it("LaTeX fora do subconjunto em excesso reprova", () => {
    const r = verifyLesson(
      lesson(["\\int_0^1 x\\,dx = \\frac12", "\\sum_{i=1}^{n} i = 10"]),
      check,
    );
    expect(r.ok).toBe(false);
  });
});

describe("frases e enunciados ($...$)", () => {
  const base: MathCheck = { variable: "x", solutions: [2, 3], values: [], final: none };
  const one = (text: string, type: "text" | "example" = "text"): LessonScript => ({
    title: "t",
    plan: [],
    steps: [{ say: "s", do: [{ type, text }] }],
  });

  it("confere a conta que aparece numa frase", () => {
    expect(verifyLesson(one("Aqui $2 + 2 = 4$ sempre."), base).ok).toBe(true);
    const bad = verifyLesson(one("Aqui $2 + 2 = 5$ sempre."), base);
    expect(bad.ok).toBe(false);
    expect(bad.issues[0]?.reason).toMatch(/frase não confere/);
  });

  it("aceita o enunciado do exemplo com as soluções certas e recusa com erradas", () => {
    expect(verifyLesson(one("Resolva $x^2 - 5x + 6 = 0$.", "example"), base).ok).toBe(true);
    expect(
      verifyLesson(one("Resolva $x^2 - 5x + 6 = 0$.", "example"), { ...base, solutions: [1, 4] })
        .ok,
    ).toBe(false);
  });

  it("as aulas de exemplo no layout do design passam na conferência", () => {
    expect(verifyLesson(sample("bhaskara"), base).ok).toBe(true);
    expect(
      verifyLesson(sample("piramide"), { variable: null, solutions: [], values: [], final: none })
        .ok,
    ).toBe(true);
  });
});

describe("linhas que não são contas", () => {
  const check = {
    variable: "x",
    solutions: [2, 3],
    values: [{ name: "Delta", value: 1 }],
    final: { kind: "none" as const, latex: "", value: null },
  };
  const lesson = (steps: LessonScript["steps"]): LessonScript => ({
    title: "T",
    plan: ["a"],
    steps,
  });

  it("regra com conclusão em palavras não é conferida", () => {
    const r = verifyLesson(
      lesson([
        {
          say: "Regra.",
          do: [{ type: "write", latex: "\\Delta = 0 \\Rightarrow \\text{uma raiz}" }],
        },
      ]),
      check,
    );
    expect(r.ok).toBe(true);
  });

  it("o exercício final do aluno não é conferido; os outros passos, sim", () => {
    const exercise = {
      say: "Sua vez.",
      do: [{ type: "example" as const, text: "Resolva $5x - 7 = 18$" }],
    };
    expect(verifyLesson(lesson([exercise]), check, { exerciseLast: true }).ok).toBe(true);
    expect(verifyLesson(lesson([exercise]), check).ok).toBe(false);
  });
});
