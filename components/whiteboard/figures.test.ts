import { describe, expect, it } from "vitest";
import {
  elementMeasure,
  FIGURE_ELEMENTS,
  FIGURE_KINDS,
  FIGURE_SIZE,
  figureGeometry,
  type FigureSpec,
  spreadLabels,
} from "./figures";

const SAMPLES: FigureSpec[] = [
  { kind: "square", side: 4 },
  { kind: "rectangle", width: 8, height: 3 },
  { kind: "circle", radius: 3 },
  { kind: "polygon", n: 6, side: 4 },
  { kind: "triangle", a: 7, b: 5, c: 8 },
  { kind: "angle", degrees: 60 },
  { kind: "cube", side: 3 },
  { kind: "box", width: 5, depth: 3, height: 2 },
  { kind: "prism", n: 6, side: 2, height: 5 },
  { kind: "pyramid", n: 4, side: 6, height: 4 },
  { kind: "cylinder", radius: 2, height: 5 },
  { kind: "cone", radius: 3, height: 4 },
  { kind: "sphere", radius: 3 },
];

describe("figureGeometry", () => {
  it("tem um exemplo para cada tipo de figura", () => {
    expect(SAMPLES.map((s) => s.kind).sort()).toEqual([...FIGURE_KINDS].sort());
  });

  it.each(SAMPLES)("$kind: desenho dentro da lousa e todos os elementos", (spec) => {
    const g = figureGeometry(spec);
    const pts = [
      ...g.strokes.flatMap((s) => s.pts),
      ...Object.values(g.elements).flatMap((e) =>
        e.shape.kind === "point" ? [e.shape.at] : e.shape.pts,
      ),
    ];
    for (const p of pts) {
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(-0.5);
      expect(p.x).toBeLessThanOrEqual(FIGURE_SIZE.width + 0.5);
      expect(p.y).toBeGreaterThanOrEqual(-0.5);
      expect(p.y).toBeLessThanOrEqual(FIGURE_SIZE.height + 0.5);
    }
    expect(Object.keys(g.elements).sort()).toEqual([...FIGURE_ELEMENTS[spec.kind]].sort());
  });

  it("cubo: só as 3 arestas do canto de trás ficam tracejadas", () => {
    const g = figureGeometry({ kind: "cube", side: 2 });
    expect(g.strokes).toHaveLength(12);
    expect(g.strokes.filter((s) => s.hidden)).toHaveLength(3);
  });

  it("pirâmide de base quadrada: 8 arestas, as de trás tracejadas", () => {
    const g = figureGeometry({ kind: "pyramid", n: 4, side: 6, height: 4 });
    expect(g.strokes).toHaveLength(8);
    const hidden = g.strokes.filter((s) => s.hidden).length;
    expect(hidden).toBeGreaterThanOrEqual(1);
    expect(hidden).toBeLessThanOrEqual(3);
  });

  it("cilindro e cone: metade de trás da base tracejada", () => {
    expect(
      figureGeometry({ kind: "cylinder", radius: 2, height: 5 }).strokes.filter((s) => s.hidden),
    ).toHaveLength(1);
    expect(
      figureGeometry({ kind: "cone", radius: 3, height: 4 }).strokes.filter((s) => s.hidden),
    ).toHaveLength(1);
  });
});

describe("elementMeasure", () => {
  it("calcula as medidas dos elementos", () => {
    const pyr: FigureSpec = { kind: "pyramid", n: 4, side: 6, height: 4 };
    expect(elementMeasure(pyr, "apothem")).toBeCloseTo(5);
    expect(elementMeasure(pyr, "base_apothem")).toBeCloseTo(3);
    expect(elementMeasure(pyr, "edge")).toBeCloseTo(Math.sqrt(34));
    expect(elementMeasure({ kind: "cube", side: 3 }, "diagonal")).toBeCloseTo(3 * Math.sqrt(3));
    expect(elementMeasure({ kind: "polygon", n: 6, side: 4 }, "apothem")).toBeCloseTo(
      2 * Math.sqrt(3),
    );
    expect(elementMeasure({ kind: "cone", radius: 3, height: 4 }, "slant")).toBeCloseTo(5);
    expect(elementMeasure({ kind: "triangle", a: 3, b: 4, c: 5 }, "height")).toBeCloseTo(2.4);
    expect(elementMeasure({ kind: "circle", radius: 3 }, "center")).toBeNull();
  });
});

describe("spreadLabels", () => {
  it("afasta rótulos sobrepostos", () => {
    const [a, b] = spreadLabels([
      { x: 100, y: 100 },
      { x: 105, y: 102 },
    ]);
    expect(Math.abs(a!.y - b!.y)).toBeGreaterThanOrEqual(24);
  });
});
