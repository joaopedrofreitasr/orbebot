import { formatNumber } from "./engine";
import { compilePlotFn } from "./plot-fn";
import type { PlotBounds } from "./schema";

/** Geometria do gráfico e do triângulo, em unidades do viewBox do SVG. */

export const PLOT_SIZE = { width: 560, height: 260, padding: 30 } as const;

export type PlotGeometry = {
  sx: (x: number) => number;
  sy: (y: number) => number;
  grid: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  axes: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  ticks: Array<{ x: number; y: number; text: string; anchor: "middle" | "end" }>;
  /** Caminho da curva; "M" de novo onde a função sai do domínio ou da janela. */
  path: string;
  /** false se a função não pôde ser compilada (não deveria passar do validador). */
  ok: boolean;
};

const SAMPLES = 320;

export function plotGeometry(fn: string, b: PlotBounds): PlotGeometry {
  const { width: W, height: H, padding: P } = PLOT_SIZE;
  const sx = (x: number) => P + ((x - b.xmin) / (b.xmax - b.xmin)) * (W - 2 * P);
  const sy = (y: number) => H - P - ((y - b.ymin) / (b.ymax - b.ymin)) * (H - 2 * P);

  const grid: PlotGeometry["grid"] = [];
  // Limita a grade para intervalos enormes (ex.: −1000 a 1000).
  const gridStepX = Math.max(1, Math.ceil((b.xmax - b.xmin) / 40));
  const gridStepY = Math.max(1, Math.ceil((b.ymax - b.ymin) / 40));
  for (let x = Math.ceil(b.xmin / gridStepX) * gridStepX; x <= b.xmax; x += gridStepX) {
    grid.push({ x1: sx(x), y1: sy(b.ymin), x2: sx(x), y2: sy(b.ymax) });
  }
  for (let y = Math.ceil(b.ymin / gridStepY) * gridStepY; y <= b.ymax; y += gridStepY) {
    grid.push({ x1: sx(b.xmin), y1: sy(y), x2: sx(b.xmax), y2: sy(y) });
  }

  const axes: PlotGeometry["axes"] = [];
  if (b.ymin <= 0 && b.ymax >= 0)
    axes.push({ x1: sx(b.xmin), y1: sy(0), x2: sx(b.xmax), y2: sy(0) });
  if (b.xmin <= 0 && b.xmax >= 0)
    axes.push({ x1: sx(0), y1: sy(b.ymin), x2: sx(0), y2: sy(b.ymax) });

  // Rótulos dos eixos: ficam no eixo se ele aparece; senão, na borda.
  const axisY = b.ymin <= 0 && b.ymax >= 0 ? sy(0) : sy(b.ymin);
  const axisX = b.xmin <= 0 && b.xmax >= 0 ? sx(0) : sx(b.xmin);
  const ticks: PlotGeometry["ticks"] = [];
  const stepX = Math.max(1, Math.ceil((b.xmax - b.xmin) / 10));
  const stepY = Math.max(1, Math.ceil((b.ymax - b.ymin) / 8));
  for (let x = Math.ceil(b.xmin / stepX) * stepX; x <= b.xmax; x += stepX) {
    if (x !== 0) ticks.push({ x: sx(x), y: axisY + 16, text: formatNumber(x), anchor: "middle" });
  }
  for (let y = Math.ceil(b.ymin / stepY) * stepY; y <= b.ymax; y += stepY) {
    if (y !== 0) ticks.push({ x: axisX - 7, y: sy(y) + 4, text: formatNumber(y), anchor: "end" });
  }

  let path = "";
  let ok = true;
  try {
    const f = compilePlotFn(fn);
    const margin = (b.ymax - b.ymin) * 0.04;
    let penUp = true;
    for (let i = 0; i <= SAMPLES; i++) {
      const xv = b.xmin + ((b.xmax - b.xmin) * i) / SAMPLES;
      const yv = f(xv);
      if (!Number.isFinite(yv) || yv < b.ymin - margin || yv > b.ymax + margin) {
        penUp = true;
        continue;
      }
      path += `${penUp ? "M" : "L"}${sx(xv).toFixed(1)} ${sy(yv).toFixed(1)} `;
      penUp = false;
    }
  } catch {
    ok = false;
  }

  return { sx, sy, grid, axes, ticks, path: path.trim(), ok };
}

export const TRIANGLE_SIZE = { width: 340, height: 210 } as const;

export type TriangleGeometry = {
  /** Ângulo reto em A; cateto b na horizontal (A→B), cateto a na vertical (A→C). */
  A: { x: number; y: number };
  B: { x: number; y: number };
  C: { x: number; y: number };
  rightAngle: string;
  labelPos: {
    a: { x: number; y: number };
    b: { x: number; y: number };
    c: { x: number; y: number };
  };
};

export function triangleGeometry(a: number, b: number): TriangleGeometry {
  const { height: H } = TRIANGLE_SIZE;
  const s = Math.min(230 / b, 140 / a);
  const Lb = b * s;
  const La = a * s;
  const A = { x: 46, y: H - 36 };
  const B = { x: 46 + Lb, y: H - 36 };
  const C = { x: 46, y: H - 36 - La };
  const mx = (B.x + C.x) / 2;
  const my = (B.y + C.y) / 2;
  const n = Math.hypot(La, Lb) || 1;
  return {
    A,
    B,
    C,
    rightAngle: `M${A.x + 16} ${A.y} v-16 h-16`,
    labelPos: {
      b: { x: (A.x + B.x) / 2, y: A.y + 26 },
      a: { x: A.x - 14, y: (A.y + C.y) / 2 + 8 },
      c: { x: mx + (La / n) * 22, y: my - (Lb / n) * 14 + 8 },
    },
  };
}
