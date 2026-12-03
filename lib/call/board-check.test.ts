// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { checkCallBoard } = await import("./board-check");

describe("checkCallBoard", () => {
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
