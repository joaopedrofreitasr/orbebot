// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { checkCallBoard } = await import("./board-check");

describe("checkCallBoard", () => {
  it("não quebra com linha que o mathjs não lê (pedido real que derrubava a lousa)", () => {
    expect(
      checkCallBoard({
        history: [],
        actions: [
          { type: "clear" },
          { type: "title", text: "Equação do 2º grau" },
          { type: "text", text: "Equação do 2º grau tem um $x^2$." },
          { type: "write", latex: "a x^2 + b x + c = 0 \\quad (a \\neq 0)", emphasis: true },
          { type: "write", latex: "\\text{a, b e c são números; } a \\neq 0" },
        ],
        check: { variable: "x", solutions: [], values: [] },
      }),
    ).toEqual({ ok: true });
  });

  it("aceita contas certas", () => {
    const r = checkCallBoard({
      history: [],
      actions: [
        { type: "write", latex: "2x + [[3]] = 11" },
        { type: "write", latex: "2x = 8" },
        { type: "write", latex: "x = 4", emphasis: true },
      ],
      check: { variable: "x", solutions: [4], values: [] },
    });
    expect(r).toEqual({ ok: true });
  });

  it("recusa conta errada (mathjs)", () => {
    const r = checkCallBoard({
      history: [],
      actions: [{ type: "write", latex: "7 \\cdot 8 = 54" }],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/não confere/);
  });

  it("recusa solução errada da incógnita", () => {
    const r = checkCallBoard({
      history: [],
      actions: [{ type: "write", latex: "x = 5" }],
      check: { variable: "x", solutions: [4], values: [] },
    });
    expect(r.ok).toBe(false);
  });

  it("usa os passos anteriores para conferir destaques", () => {
    const history = [[{ type: "write", latex: "2x + [[3]] = 11" }]];
    const ok = checkCallBoard({ history, actions: [{ type: "highlight", target: "3" }] });
    expect(ok).toEqual({ ok: true });

    const missing = checkCallBoard({ history: [], actions: [{ type: "highlight", target: "3" }] });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors[0]).not.toMatch(/^Passo/);
  });

  it("recusa campos de layout e ações desconhecidas", () => {
    expect(
      checkCallBoard({ history: [], actions: [{ type: "write", latex: "1", x: 10 }] }).ok,
    ).toBe(false);
    expect(checkCallBoard({ history: [], actions: [{ type: "explode" }] }).ok).toBe(false);
  });

  it("recusa conferência malformada", () => {
    const r = checkCallBoard({
      history: [],
      actions: [{ type: "write", latex: "1 + 1 = 2" }],
      check: { variable: "x y", solutions: [], values: [] },
    });
    expect(r.ok).toBe(false);
  });
});

describe("checkCallBoard com figuras", () => {
  const pyramid = { type: "figure", kind: "pyramid", n: 4, side: 6, height: 4 };

  it("aceita pirâmide com rótulos certos e destaque depois", () => {
    expect(
      checkCallBoard({
        history: [],
        actions: [{ ...pyramid, labels: { side: "6", apothem: "5" } }],
      }),
    ).toEqual({ ok: true });
    expect(
      checkCallBoard({
        history: [[pyramid]],
        actions: [{ type: "reveal", element: "height", text: "h = 4" }],
      }),
    ).toEqual({ ok: true });
  });

  it("recusa rótulo com medida errada (no desenho ou no destaque)", () => {
    expect(
      checkCallBoard({ history: [], actions: [{ ...pyramid, labels: { apothem: "6" } }] }).ok,
    ).toBe(false);
    expect(
      checkCallBoard({
        history: [[pyramid]],
        actions: [{ type: "reveal", element: "apothem", text: "7" }],
      }).ok,
    ).toBe(false);
  });

  it("recusa medidas que não existem na figura e destaque sem figura", () => {
    expect(
      checkCallBoard({
        history: [],
        actions: [{ type: "figure", kind: "cube", side: 2, radius: 1 }],
      }).ok,
    ).toBe(false);
    expect(
      checkCallBoard({ history: [], actions: [{ type: "reveal", element: "height" }] }).ok,
    ).toBe(false);
  });
});
