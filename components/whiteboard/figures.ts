/**
 * Figuras da lousa (planas e sólidos 3D).
 *
 * O Claude só diz o tipo, as medidas e os rótulos ({"type":"figure","kind":"pyramid",
 * "n":4,"side":6,"height":4}). Aqui calculamos tudo o que é desenho: posição dos
 * vértices, perspectiva cavaleira dos sólidos, quais arestas ficam escondidas
 * (tracejadas) e onde vai cada rótulo. Sem DOM: o renderizador só traça as linhas.
 */

export const FIGURE_KINDS = [
  "square",
  "rectangle",
  "circle",
  "polygon",
  "triangle",
  "angle",
  "cube",
  "box",
  "prism",
  "pyramid",
  "cylinder",
  "cone",
  "sphere",
] as const;
export type FigureKind = (typeof FIGURE_KINDS)[number];

export const FIGURE_FIELDS_ALL = [
  "n",
  "side",
  "width",
  "height",
  "depth",
  "radius",
  "a",
  "b",
  "c",
  "degrees",
] as const;
export type FigureField = (typeof FIGURE_FIELDS_ALL)[number];

/** Medidas obrigatórias de cada figura (nenhuma outra é aceita). */
export const FIGURE_FIELDS: Record<FigureKind, readonly FigureField[]> = {
  square: ["side"],
  rectangle: ["width", "height"],
  circle: ["radius"],
  polygon: ["n", "side"],
  triangle: ["a", "b", "c"],
  angle: ["degrees"],
  cube: ["side"],
  box: ["width", "depth", "height"],
  prism: ["n", "side", "height"],
  pyramid: ["n", "side", "height"],
  cylinder: ["radius", "height"],
  cone: ["radius", "height"],
  sphere: ["radius"],
};

/** Elementos que podem ter rótulo ou ser destacados ("reveal"). */
export const FIGURE_ELEMENTS: Record<FigureKind, readonly string[]> = {
  square: ["side", "diagonal", "center"],
  rectangle: ["width", "height", "diagonal"],
  circle: ["radius", "diameter", "center"],
  polygon: ["side", "apothem", "radius", "center"],
  triangle: ["a", "b", "c", "height", "A", "B", "C"],
  angle: ["angle"],
  cube: ["side", "face_diagonal", "diagonal", "base"],
  box: ["width", "depth", "height", "diagonal", "base"],
  prism: ["side", "height", "base"],
  pyramid: ["side", "height", "apothem", "base_apothem", "edge", "base"],
  cylinder: ["radius", "height", "base"],
  cone: ["radius", "height", "slant", "base"],
  sphere: ["radius", "center"],
};

export const SOLID_KINDS: readonly FigureKind[] = [
  "cube",
  "box",
  "prism",
  "pyramid",
  "cylinder",
  "cone",
  "sphere",
];

/** Lados da base aceitos: polígono plano 3–12; prisma e pirâmide 3–8. */
export function sidesRange(kind: FigureKind): [number, number] {
  return kind === "polygon" ? [3, 12] : [3, 8];
}

export type FigureSpec = { kind: FigureKind } & Partial<Record<FigureField, number>>;

const num = (spec: FigureSpec, f: FigureField): number => spec[f] ?? 1;

/* ------------------------------------------------------------------------- */
/* Medidas dos elementos (para conferir rótulos com número)                   */
/* ------------------------------------------------------------------------- */

const circumradius = (n: number, s: number) => s / (2 * Math.sin(Math.PI / n));
const apothemOf = (n: number, s: number) => s / (2 * Math.tan(Math.PI / n));

/** Altura do triângulo relativa ao lado c (base), pela fórmula de Heron. */
function triangleHeight(a: number, b: number, c: number): number {
  const p = (a + b + c) / 2;
  const area = Math.sqrt(Math.max(0, p * (p - a) * (p - b) * (p - c)));
  return (2 * area) / c;
}

/**
 * Comprimento (ou ângulo, em graus) de um elemento, na unidade das medidas.
 * null quando o elemento não tem medida (centro, vértice, base).
 */
export function elementMeasure(spec: FigureSpec, element: string): number | null {
  const s = num(spec, "side");
  const n = num(spec, "n");
  const r = num(spec, "radius");
  const h = num(spec, "height");
  const w = num(spec, "width");
  const d = num(spec, "depth");
  switch (spec.kind) {
    case "square":
      return element === "side" ? s : element === "diagonal" ? s * Math.SQRT2 : null;
    case "rectangle":
      return element === "width"
        ? w
        : element === "height"
          ? h
          : element === "diagonal"
            ? Math.hypot(w, h)
            : null;
    case "circle":
      return element === "radius" ? r : element === "diameter" ? 2 * r : null;
    case "polygon":
      return element === "side"
        ? s
        : element === "apothem"
          ? apothemOf(n, s)
          : element === "radius"
            ? circumradius(n, s)
            : null;
    case "triangle": {
      const a = num(spec, "a");
      const b = num(spec, "b");
      const c = num(spec, "c");
      return element === "a"
        ? a
        : element === "b"
          ? b
          : element === "c"
            ? c
            : element === "height"
              ? triangleHeight(a, b, c)
              : null;
    }
    case "angle":
      return element === "angle" ? num(spec, "degrees") : null;
    case "cube":
      return element === "side"
        ? s
        : element === "face_diagonal"
          ? s * Math.SQRT2
          : element === "diagonal"
            ? s * Math.sqrt(3)
            : null;
    case "box":
      return element === "width"
        ? w
        : element === "depth"
          ? d
          : element === "height"
            ? h
            : element === "diagonal"
              ? Math.sqrt(w * w + d * d + h * h)
              : null;
    case "prism":
      return element === "side" ? s : element === "height" ? h : null;
    case "pyramid": {
      const ab = apothemOf(n, s);
      return element === "side"
        ? s
        : element === "height"
          ? h
          : element === "base_apothem"
            ? ab
            : element === "apothem"
              ? Math.hypot(h, ab)
              : element === "edge"
                ? Math.hypot(h, circumradius(n, s))
                : null;
    }
    case "cylinder":
      return element === "radius" ? r : element === "height" ? h : null;
    case "cone":
      return element === "radius"
        ? r
        : element === "height"
          ? h
          : element === "slant"
            ? Math.hypot(r, h)
            : null;
    case "sphere":
      return element === "radius" ? r : null;
  }
}

/* ------------------------------------------------------------------------- */
/* Geometria do desenho                                                        */
/* ------------------------------------------------------------------------- */

export type Pt = { x: number; y: number };

/** Uma linha do contorno (aberta ou fechada); escondida = tracejada. */
export type Stroke = { pts: Pt[]; hidden: boolean; closed?: boolean };

export type ElementShape =
  | { kind: "segment"; pts: [Pt, Pt]; hidden: boolean }
  | { kind: "point"; at: Pt }
  | { kind: "arc"; pts: Pt[] }
  | { kind: "region"; pts: Pt[] };

export type ElementGeo = { shape: ElementShape; labelAt: Pt; anchor: "start" | "middle" | "end" };

export type FigureGeometry = {
  width: number;
  height: number;
  strokes: Stroke[];
  elements: Record<string, ElementGeo>;
};

export const FIGURE_SIZE = { width: 380, height: 270, padding: 40 } as const;

type Raw = {
  strokes: Stroke[];
  elements: Record<string, ElementShape>;
};

type P3 = { x: number; y: number; z: number };

/** Perspectiva cavaleira: o fundo sobe para a direita (como nos livros). */
const K = 0.5;
const TH = (35 * Math.PI) / 180;
const project = (p: P3): Pt => ({
  x: p.x + p.z * K * Math.cos(TH),
  y: p.y + p.z * K * Math.sin(TH),
});
/** Direção de quem olha (para conferir quais faces aparecem). */
const VIEW: P3 = { x: K * Math.cos(TH), y: K * Math.sin(TH), z: -1 };

const sub = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: P3, b: P3): P3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const mid3 = (a: P3, b: P3): P3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const avg3 = (ps: P3[]): P3 => ({
  x: ps.reduce((s, p) => s + p.x, 0) / ps.length,
  y: ps.reduce((s, p) => s + p.y, 0) / ps.length,
  z: ps.reduce((s, p) => s + p.z, 0) / ps.length,
});

/**
 * Poliedro: uma aresta aparece se pelo menos uma das faces vizinhas está
 * virada para quem olha; senão, fica tracejada.
 */
function polyhedronStrokes(vs: P3[], faces: number[][]): Stroke[] {
  const center = avg3(vs);
  const visible = faces.map((f) => {
    const [i0, i1, i2] = f;
    const a = vs[i0 ?? 0]!;
    let n = cross(sub(vs[i1 ?? 0]!, a), sub(vs[i2 ?? 0]!, a));
    const fc = avg3(f.map((i) => vs[i]!));
    if (dot(n, sub(fc, center)) < 0) n = { x: -n.x, y: -n.y, z: -n.z };
    return dot(n, VIEW) > 1e-9;
  });
  const edges = new Map<string, { i: number; j: number; vis: boolean }>();
  faces.forEach((f, fi) => {
    f.forEach((i, k) => {
      const j = f[(k + 1) % f.length]!;
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      const e = edges.get(key) ?? { i, j, vis: false };
      e.vis = e.vis || (visible[fi] ?? false);
      edges.set(key, e);
    });
  });
  // Escondidas primeiro: as visíveis passam por cima.
  return [...edges.values()]
    .sort((a, b) => Number(a.vis) - Number(b.vis))
    .map((e) => ({ pts: [project(vs[e.i]!), project(vs[e.j]!)], hidden: !e.vis }));
}

/** Vértices de um polígono regular de n lados (lado s) no plano xz, com um lado na frente. */
function regularBase(n: number, s: number, y: number): P3[] {
  const R = circumradius(n, s);
  const start = -Math.PI / 2 - Math.PI / n;
  return Array.from({ length: n }, (_, k) => {
    const t = start + (2 * Math.PI * k) / n;
    return { x: R * Math.cos(t), y, z: R * Math.sin(t) };
  });
}

/** Índice do lado da base mais à frente (menor z médio). */
function frontEdge(base: P3[]): number {
  let best = 0;
  let bestZ = Infinity;
  base.forEach((p, k) => {
    const z = (p.z + base[(k + 1) % base.length]!.z) / 2;
    if (z < bestZ - 1e-9) {
      bestZ = z;
      best = k;
    }
  });
  return best;
}

type Projector = (p: P3) => Pt;

/**
 * Sólidos redondos (cilindro, cone): círculos viram elipses "deitadas", como
 * nos livros (sem a inclinação da perspectiva cavaleira).
 */
const ROUND_TILT = 0.32;
const projectRound: Projector = (p) => ({ x: p.x, y: p.y + p.z * ROUND_TILT });

const seg3 = (a: P3, b: P3, hidden: boolean, pr: Projector = project): ElementShape => ({
  kind: "segment",
  pts: [pr(a), pr(b)],
  hidden,
});

/** Círculo horizontal (y fixo) projetado, como polilinha. */
function ring(r: number, y: number, t0: number, t1: number, steps = 64): Pt[] {
  return Array.from({ length: steps + 1 }, (_, k) => {
    const t = t0 + ((t1 - t0) * k) / steps;
    return projectRound({ x: r * Math.cos(t), y, z: r * Math.sin(t) });
  });
}

function rawGeometry(spec: FigureSpec): Raw {
  const s = num(spec, "side");
  const n = Math.round(num(spec, "n"));
  const r = num(spec, "radius");
  const h = num(spec, "height");
  const w = num(spec, "width");
  const d = num(spec, "depth");

  switch (spec.kind) {
    case "square":
    case "rectangle": {
      const W = spec.kind === "square" ? s : w;
      const H = spec.kind === "square" ? s : h;
      const A = { x: 0, y: 0 };
      const B = { x: W, y: 0 };
      const C = { x: W, y: H };
      const D = { x: 0, y: H };
      const elements: Record<string, ElementShape> = {
        diagonal: { kind: "segment", pts: [A, C], hidden: false },
      };
      if (spec.kind === "square") {
        elements.side = { kind: "segment", pts: [A, B], hidden: false };
        elements.center = { kind: "point", at: { x: W / 2, y: H / 2 } };
      } else {
        elements.width = { kind: "segment", pts: [A, B], hidden: false };
        elements.height = { kind: "segment", pts: [B, C], hidden: false };
      }
      return { strokes: [{ pts: [A, B, C, D], hidden: false, closed: true }], elements };
    }

    case "circle": {
      const pts = Array.from({ length: 73 }, (_, k) => {
        const t = (2 * Math.PI * k) / 72;
        return { x: r * Math.cos(t), y: r * Math.sin(t) };
      });
      const O = { x: 0, y: 0 };
      return {
        strokes: [{ pts, hidden: false }],
        elements: {
          radius: {
            kind: "segment",
            pts: [O, { x: r * Math.cos(0.6), y: r * Math.sin(0.6) }],
            hidden: false,
          },
          diameter: {
            kind: "segment",
            pts: [
              { x: -r, y: 0 },
              { x: r, y: 0 },
            ],
            hidden: false,
          },
          center: { kind: "point", at: O },
        },
      };
    }

    case "polygon": {
      const R = circumradius(n, s);
      const start = -Math.PI / 2 - Math.PI / n;
      const pts = Array.from({ length: n }, (_, k) => {
        const t = start + (2 * Math.PI * k) / n;
        return { x: R * Math.cos(t), y: R * Math.sin(t) };
      });
      const O = { x: 0, y: 0 };
      const p0 = pts[0]!;
      const p1 = pts[1]!;
      return {
        strokes: [{ pts, hidden: false, closed: true }],
        elements: {
          side: { kind: "segment", pts: [p0, p1], hidden: false },
          apothem: {
            kind: "segment",
            pts: [O, { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 }],
            hidden: false,
          },
          radius: { kind: "segment", pts: [O, p1], hidden: false },
          center: { kind: "point", at: O },
        },
      };
    }

    case "triangle": {
      const a = num(spec, "a");
      const b = num(spec, "b");
      const c = num(spec, "c");
      const A = { x: 0, y: 0 };
      const B = { x: c, y: 0 };
      const cx = (b * b + c * c - a * a) / (2 * c);
      const C = { x: cx, y: Math.sqrt(Math.max(0, b * b - cx * cx)) };
      const foot = { x: cx, y: 0 };
      const strokes: Stroke[] = [{ pts: [A, B, C], hidden: false, closed: true }];
      return {
        strokes,
        elements: {
          a: { kind: "segment", pts: [B, C], hidden: false },
          b: { kind: "segment", pts: [A, C], hidden: false },
          c: { kind: "segment", pts: [A, B], hidden: false },
          height: { kind: "segment", pts: [C, foot], hidden: true },
          A: { kind: "point", at: A },
          B: { kind: "point", at: B },
          C: { kind: "point", at: C },
        },
      };
    }

    case "angle": {
      const deg = num(spec, "degrees");
      const t = (deg * Math.PI) / 180;
      const O = { x: 0, y: 0 };
      const L = 1;
      const arc = Array.from({ length: 41 }, (_, k) => ({
        x: 0.32 * Math.cos((t * k) / 40),
        y: 0.32 * Math.sin((t * k) / 40),
      }));
      return {
        strokes: [
          { pts: [O, { x: L, y: 0 }], hidden: false },
          { pts: [O, { x: L * Math.cos(t), y: L * Math.sin(t) }], hidden: false },
        ],
        elements: { angle: { kind: "arc", pts: arc } },
      };
    }

    case "cube":
    case "box": {
      const W = spec.kind === "cube" ? s : w;
      const D = spec.kind === "cube" ? s : d;
      const H = spec.kind === "cube" ? s : h;
      // 0-3: base (frente esq., frente dir., fundo dir., fundo esq.); 4-7: topo.
      const vs: P3[] = [
        { x: 0, y: 0, z: 0 },
        { x: W, y: 0, z: 0 },
        { x: W, y: 0, z: D },
        { x: 0, y: 0, z: D },
        { x: 0, y: H, z: 0 },
        { x: W, y: H, z: 0 },
        { x: W, y: H, z: D },
        { x: 0, y: H, z: D },
      ];
      const faces = [
        [0, 1, 2, 3],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [1, 2, 6, 5],
        [2, 3, 7, 6],
        [3, 0, 4, 7],
      ];
      const v = (i: number) => vs[i]!;
      const elements: Record<string, ElementShape> = {
        diagonal: seg3(v(0), v(6), true),
        base: { kind: "region", pts: [0, 1, 2, 3].map((i) => project(v(i))) },
      };
      if (spec.kind === "cube") {
        elements.side = seg3(v(0), v(1), false);
        elements.face_diagonal = seg3(v(0), v(5), false);
      } else {
        elements.width = seg3(v(0), v(1), false);
        elements.height = seg3(v(1), v(5), false);
        elements.depth = seg3(v(1), v(2), false);
      }
      return { strokes: polyhedronStrokes(vs, faces), elements };
    }

    case "prism":
    case "pyramid": {
      const base = regularBase(n, s, 0);
      const k = frontEdge(base);
      const b0 = base[k]!;
      const b1 = base[(k + 1) % n]!;
      const O: P3 = { x: 0, y: 0, z: 0 };
      if (spec.kind === "prism") {
        const top = regularBase(n, s, h);
        const vs = [...base, ...top];
        const faces = [
          base.map((_, i) => i),
          top.map((_, i) => n + i),
          ...base.map((_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i]),
        ];
        return {
          strokes: polyhedronStrokes(vs, faces),
          elements: {
            side: seg3(b0, b1, false),
            height: seg3(b1, top[(k + 1) % n]!, false),
            base: { kind: "region", pts: base.map(project) },
          },
        };
      }
      const apex: P3 = { x: 0, y: h, z: 0 };
      const vs = [...base, apex];
      const faces = [base.map((_, i) => i), ...base.map((_, i) => [i, (i + 1) % n, n])];
      const m = mid3(b0, b1);
      return {
        strokes: polyhedronStrokes(vs, faces),
        elements: {
          side: seg3(b0, b1, false),
          height: seg3(apex, O, true),
          apothem: seg3(apex, m, false),
          base_apothem: seg3(O, m, true),
          edge: seg3(apex, b1, false),
          base: { kind: "region", pts: base.map(project) },
        },
      };
    }

    case "cylinder": {
      // Na projeção "deitada", a lateral toca a elipse em t = 0 e t = π.
      return {
        strokes: [
          { pts: ring(r, 0, 0, Math.PI), hidden: true },
          { pts: ring(r, 0, Math.PI, 2 * Math.PI), hidden: false },
          { pts: ring(r, h, 0, 2 * Math.PI), hidden: false },
          {
            pts: [
              { x: -r, y: 0 },
              { x: -r, y: h },
            ],
            hidden: false,
          },
          {
            pts: [
              { x: r, y: 0 },
              { x: r, y: h },
            ],
            hidden: false,
          },
        ],
        elements: {
          radius: seg3({ x: 0, y: h, z: 0 }, { x: r, y: h, z: 0 }, false, projectRound),
          height: seg3({ x: r, y: 0, z: 0 }, { x: r, y: h, z: 0 }, false, projectRound),
          base: { kind: "region", pts: ring(r, 0, 0, 2 * Math.PI) },
        },
      };
    }

    case "cone": {
      // Base: elipse x = r·cos t, y = q·sin t (q = r·inclinação); ápice em (0, h).
      // A lateral toca a elipse onde a reta do ápice é tangente: sin t = q/h.
      const q = r * ROUND_TILT;
      const st = Math.min(1, q / h);
      const ct = Math.sqrt(1 - st * st);
      const tr = { x: r * ct, y: q * st };
      const tl = { x: -r * ct, y: q * st };
      const apex = { x: 0, y: h };
      const ta = Math.asin(st);
      const tb = Math.PI - ta;
      // Arco de trás (tb -> ta passando por cima) fica escondido; o da frente aparece.
      return {
        strokes: [
          { pts: ring(r, 0, ta, tb), hidden: true },
          { pts: ring(r, 0, tb, ta + 2 * Math.PI), hidden: false },
          { pts: [apex, tl], hidden: false },
          { pts: [apex, tr], hidden: false },
        ],
        elements: {
          radius: seg3({ x: 0, y: 0, z: 0 }, { x: r, y: 0, z: 0 }, true, projectRound),
          height: seg3({ x: 0, y: h, z: 0 }, { x: 0, y: 0, z: 0 }, true, projectRound),
          slant: { kind: "segment", pts: [apex, tr], hidden: false },
          base: { kind: "region", pts: ring(r, 0, 0, 2 * Math.PI) },
        },
      };
    }

    case "sphere": {
      const outline = Array.from({ length: 73 }, (_, k) => {
        const t = (2 * Math.PI * k) / 72;
        return { x: r * Math.cos(t), y: r * Math.sin(t) };
      });
      const eq = (t0: number, t1: number) =>
        Array.from({ length: 37 }, (_, k) => {
          const t = t0 + ((t1 - t0) * k) / 36;
          return { x: r * Math.cos(t), y: 0.28 * r * Math.sin(t) };
        });
      const O = { x: 0, y: 0 };
      return {
        strokes: [
          { pts: outline, hidden: false },
          { pts: eq(0, Math.PI), hidden: true },
          { pts: eq(Math.PI, 2 * Math.PI), hidden: false },
        ],
        elements: {
          radius: { kind: "segment", pts: [O, { x: r, y: 0 }], hidden: false },
          center: { kind: "point", at: O },
        },
      };
    }
  }
}

function elementPoints(e: ElementShape): Pt[] {
  return e.kind === "point" ? [e.at] : e.pts;
}

/**
 * Geometria pronta para desenhar num SVG (y para baixo), já encaixada no
 * tamanho da lousa e com a posição de cada rótulo.
 */
export function figureGeometry(spec: FigureSpec): FigureGeometry {
  const raw = rawGeometry(spec);
  const { width: W, height: H, padding: P } = FIGURE_SIZE;
  const all = [
    ...raw.strokes.flatMap((s) => s.pts),
    ...Object.values(raw.elements).flatMap(elementPoints),
  ];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.min(
    (W - 2 * P) / Math.max(maxX - minX, 1e-9),
    (H - 2 * P) / Math.max(maxY - minY, 1e-9),
  );
  const offX = (W - (maxX - minX) * scale) / 2;
  const offY = (H - (maxY - minY) * scale) / 2;
  const tf = (p: Pt): Pt => ({
    x: offX + (p.x - minX) * scale,
    y: H - (offY + (p.y - minY) * scale),
  });

  const strokes = raw.strokes.map((s) => ({ ...s, pts: s.pts.map(tf) }));
  const outline = strokes.flatMap((s) => s.pts);
  const center = {
    x: outline.reduce((a, p) => a + p.x, 0) / outline.length,
    y: outline.reduce((a, p) => a + p.y, 0) / outline.length,
  };

  const elements: Record<string, ElementGeo> = {};
  for (const [name, e] of Object.entries(raw.elements)) {
    const shape: ElementShape =
      e.kind === "point"
        ? { kind: "point", at: tf(e.at) }
        : e.kind === "segment"
          ? { kind: "segment", pts: [tf(e.pts[0]), tf(e.pts[1])], hidden: e.hidden }
          : { kind: e.kind, pts: e.pts.map(tf) };
    elements[name] = { shape, ...labelPlacement(shape, center) };
  }
  return { width: W, height: H, strokes, elements };
}

/** Rótulo afastado do meio da figura (para não ficar em cima das linhas). */
function labelPlacement(
  shape: ElementShape,
  center: Pt,
): { labelAt: Pt; anchor: ElementGeo["anchor"] } {
  let at: Pt;
  let dir: Pt;
  if (shape.kind === "point") {
    at = shape.at;
    dir = { x: at.x - center.x, y: at.y - center.y };
    if (Math.hypot(dir.x, dir.y) < 1) dir = { x: 1, y: -1 };
  } else if (shape.kind === "segment") {
    const [a, b] = shape.pts;
    at = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let nx = -(b.y - a.y);
    let ny = b.x - a.x;
    if (nx * (at.x - center.x) + ny * (at.y - center.y) < 0) {
      nx = -nx;
      ny = -ny;
    }
    // Segmento passando pelo meio (altura, raio): rótulo ao lado, à direita.
    // Segmento interno (tracejado: altura, apótema da base) ou pelo meio da
    // figura: rótulo sempre à direita, para não brigar com os de fora.
    if ((shape.hidden || Math.hypot(at.x - center.x, at.y - center.y) < 12) && nx < 0) {
      nx = -nx;
      ny = -ny;
    }
    dir = { x: nx, y: ny };
  } else {
    const pts = shape.pts;
    at = pts[Math.floor(pts.length / 2)] ?? center;
    if (shape.kind === "region")
      at = {
        x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
        y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
      };
    dir = shape.kind === "region" ? { x: 0, y: 0 } : { x: at.x - center.x, y: at.y - center.y };
  }
  const len = Math.hypot(dir.x, dir.y);
  const gap = shape.kind === "region" ? 0 : 16;
  const ux = len ? dir.x / len : 0;
  const uy = len ? dir.y / len : 0;
  const labelAt = { x: at.x + ux * gap, y: at.y + uy * gap + 6 };
  const anchor = ux > 0.35 ? "start" : ux < -0.35 ? "end" : "middle";
  return { labelAt, anchor };
}

export function pointsToPath(pts: Pt[], closed = false): string {
  if (pts.length === 0) return "";
  const [first, ...rest] = pts;
  return `M${first!.x.toFixed(1)} ${first!.y.toFixed(1)}${rest
    .map((p) => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join("")}${closed ? "Z" : ""}`;
}

/** Afasta rótulos que cairiam um em cima do outro (desce o mais novo). */
export function spreadLabels(points: Pt[], minGap = 24): Pt[] {
  const placed: Pt[] = [];
  for (const p of points) {
    let q = { ...p };
    for (let tries = 0; tries < 6; tries++) {
      const hit = placed.some((o) => Math.abs(o.x - q.x) < 40 && Math.abs(o.y - q.y) < minGap);
      if (!hit) break;
      q = { x: q.x, y: q.y + minGap };
    }
    placed.push(q);
  }
  return placed;
}

/** Só o tipo e as medidas de uma ação "figure" (sem rótulos). */
export function specOf(a: FigureSpec): FigureSpec {
  const spec: FigureSpec = { kind: a.kind };
  for (const f of FIGURE_FIELDS_ALL) if (a[f] !== undefined) spec[f] = a[f];
  return spec;
}
