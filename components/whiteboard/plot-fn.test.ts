import { describe, expect, it } from "vitest";
import { checkPlotFn, compilePlotFn, PlotFnError } from "./plot-fn";

const f = (src: string, x: number) => compilePlotFn(src)(x);

describe("compilePlotFn: contas", () => {
  it("respeita a precedência", () => {
    expect(f("x^2 - 4", 3)).toBe(5);
    expect(f("1 + 2 * 3", 0)).toBe(7);
    expect(f("(1 + 2) * 3", 0)).toBe(9);
    expect(f("8 / 4 / 2", 0)).toBe(1);
    expect(f("10 - 3 - 2", 0)).toBe(5);
  });

  it("potência associa à direita e vence o sinal (−x² = −(x²))", () => {
    expect(f("2^3^2", 0)).toBe(512);
    expect(f("-x^2", 3)).toBe(-9);
    expect(f("(-x)^2", 3)).toBe(9);
    expect(f("2^-1", 0)).toBe(0.5);
  });

  it("aceita multiplicação implícita", () => {
    expect(f("2x", 3)).toBe(6);
    expect(f("2x^2", 3)).toBe(18);
    expect(f("3(x + 1)", 1)).toBe(6);
    expect(f("x(x - 1)", 4)).toBe(12);
    expect(f("(x + 1)(x - 1)", 3)).toBe(8);
    expect(f("2pi", 0)).toBeCloseTo(2 * Math.PI);
    expect(f("2sin(x)", Math.PI / 2)).toBeCloseTo(2);
  });

  it("2 - x não vira multiplicação implícita", () => {
    expect(f("2 - x", 5)).toBe(-3);
    expect(f("2x - 1", 5)).toBe(9);
  });

  it("tem funções e constantes", () => {
    expect(f("sqrt(x)", 16)).toBe(4);
    expect(f("abs(x)", -3)).toBe(3);
    expect(f("ln(e)", 0)).toBeCloseTo(1);
    expect(f("log(1000)", 0)).toBeCloseTo(3);
    expect(f("exp(0)", 0)).toBe(1);
    expect(f("cos(pi)", 0)).toBeCloseTo(-1);
    expect(f("tan(0)", 0)).toBe(0);
  });

  it("normaliza a escrita brasileira e símbolos", () => {
    expect(f("x² − 4", 3)).toBe(5); // menos unicode e ²
    expect(f("2·x", 3)).toBe(6);
    expect(f("0,5x", 4)).toBe(2); // vírgula decimal
    expect(f("π", 0)).toBeCloseTo(Math.PI);
    expect(f("  X ^ 2  ", 2)).toBe(4);
  });

  it("fora do domínio devolve NaN ou infinito (a caneta levanta)", () => {
    expect(f("sqrt(x)", -1)).toBeNaN();
    expect(f("1/x", 0)).toBe(Infinity);
  });
});

describe("compilePlotFn: segurança (sem eval)", () => {
  const bad = [
    "alert(1)",
    "constructor",
    "x.constructor",
    "process.exit()",
    "x; 1",
    "x = 2",
    "[1]",
    "`x`",
    "'x'",
    "Function('return 1')",
    "eval(x)",
    "y + 1",
    "this",
    "__proto__",
  ];
  it.each(bad)("recusa %s", (src) => {
    expect(() => compilePlotFn(src)).toThrow(PlotFnError);
  });

  it("recusa expressão longa demais", () => {
    expect(() => compilePlotFn("x+".repeat(70) + "x")).toThrow(/120 caracteres/);
  });

  it("recusa aninhamento exagerado", () => {
    expect(() => compilePlotFn("(".repeat(45) + "x" + ")".repeat(45))).toThrow(/aninhada/);
  });
});

describe("compilePlotFn: erros com mensagem clara", () => {
  it.each([
    ["", /vazia/],
    ["x +", /termina no meio/],
    ["(x + 1", /fechar um parêntese/],
    ["x + 1)", /sobrando/],
    ["sin x", /parênteses depois de "sin"/],
    ["x * * 2", /operador fora do lugar/],
    ["foo(x)", /não permitido.*"foo"/],
    ["x # 2", /Caractere não permitido.*"#"/],
  ])("%s", (src, msg) => {
    expect(() => compilePlotFn(src)).toThrow(msg);
  });

  it("checkPlotFn não lança", () => {
    expect(checkPlotFn("x^2")).toEqual({ ok: true });
    expect(checkPlotFn("alert(1)")).toMatchObject({
      ok: false,
      message: expect.stringContaining("alert"),
    });
  });
});
