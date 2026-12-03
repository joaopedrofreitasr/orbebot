import { describe, expect, it } from "vitest";
import { checkFigureLabel, labelValue } from "./figure-labels";

describe("labelValue", () => {
  it.each([
    ["6", 6],
    ["h = 4", 4],
    ["5 cm", 5],
    ["3√3", 3 * Math.sqrt(3)],
    ["√2", Math.SQRT2],
    ["2π", 2 * Math.PI],
    ["8,49", 8.49],
    ["60°", 60],
  ])("%s", (text, value) => {
    expect(labelValue(text)?.value).toBeCloseTo(value);
  });

  it("ignora rótulos sem número e texto livre", () => {
    expect(labelValue("h")).toBeNull();
    expect(labelValue("x + 1")).toBeNull();
    expect(labelValue("O")).toBeNull();
    expect(labelValue("import('fs')")).toBeNull();
  });

  it("marca arredondamento", () => {
    expect(labelValue("d ≈ 5,83")).toEqual({ value: 5.83, approx: true });
  });
});

describe("checkFigureLabel", () => {
  const pyr = { kind: "pyramid" as const, n: 4, side: 6, height: 4 };
  it("aceita o valor certo e recusa o errado", () => {
    expect(checkFigureLabel(pyr, "apothem", "5")).toBeNull();
    expect(checkFigureLabel(pyr, "apothem", "g = 5 cm")).toBeNull();
    expect(checkFigureLabel(pyr, "apothem", "6")).toMatch(/não confere/);
    expect(checkFigureLabel(pyr, "edge", "≈ 5,83")).toBeNull();
    expect(checkFigureLabel(pyr, "edge", "5,8")).toBeNull();
    expect(checkFigureLabel(pyr, "height", "h")).toBeNull();
  });
});
