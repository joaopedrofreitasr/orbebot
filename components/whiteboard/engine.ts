import { normalizeTarget, parseMarks, type Segment } from "./marks";
import { type FigureSpec, SOLID_KINDS, specOf } from "./figures";
import type { ActionOf, BoardAction, HighlightColor, LessonScript, PlotBounds } from "./schema";
import { plotBounds } from "./schema";

/**
 * Executor da lousa: estado puro + aplicação de ações.
 * Sem DOM e sem tempo: quem anima é o renderizador; quem espera é o player.
 * "Modo instantâneo" = buildBoard(script, n): reconstrói o estado até o passo n.
 */

export type MarkState = { color: HighlightColor | null; struck: boolean };

/** Coluna da lousa (como no design): explicação à esquerda, exemplo à direita. */
export type Zone = "explain" | "example";

export type LineItem = {
  kind: "line";
  id: number;
  zone: Zone;
  segments: Segment[];
  /** Estado de cada segmento marcado, pelo índice em `segments`. */
  marks: Record<number, MarkState>;
  emphasis: boolean;
  notes: Array<{ id: number; text: string; animated: boolean }>;
  animated: boolean;
};

export type PlotItem = {
  kind: "plot";
  id: number;
  zone: Zone;
  fn: string;
  bounds: PlotBounds;
  points: Array<{ id: number; x: number; y: number; text: string; animated: boolean }>;
  animated: boolean;
};

export type TriangleItem = {
  kind: "triangle";
  id: number;
  zone: Zone;
  a: number;
  b: number;
  labels: { a: string; b: string; c: string };
  /** Rótulos trocados por "label" (aparecem em verde-menta). */
  changed: { a: boolean; b: boolean; c: boolean };
  animated: boolean;
};

export type FigureItem = {
  kind: "figure";
  id: number;
  zone: Zone;
  spec: FigureSpec;
  /** Rótulos dados ao desenhar (elemento -> texto). */
  labels: Record<string, string>;
  /** Elementos destacados depois, em cor ("reveal"). */
  reveals: Array<{
    id: number;
    element: string;
    text: string | null;
    color: HighlightColor;
    animated: boolean;
  }>;
  animated: boolean;
};

/** Frase curta (com matemática entre $...$) ou enunciado do exemplo. */
export type TextItem = {
  kind: "text";
  id: number;
  zone: Zone;
  text: string;
  /** "example": abre a coluna de exemplo (pílula "Exemplo" + enunciado). */
  role: "text" | "example";
  animated: boolean;
};

export type BoardItem = LineItem | PlotItem | TriangleItem | FigureItem | TextItem;

export type BoardState = {
  items: BoardItem[];
  nextId: number;
  /** Título escrito à mão no topo da lousa. */
  title: { id: number; text: string; animated: boolean } | null;
  /** Coluna onde as próximas ações aparecem. */
  zone: Zone;
  /** Avisos de ações que não puderam ser aplicadas (o validador deve evitar). */
  warnings: string[];
};

export const EMPTY_BOARD: BoardState = {
  items: [],
  nextId: 1,
  title: null,
  zone: "explain",
  warnings: [],
};

type ApplyOptions = { animated: boolean };

export function applyAction(
  state: BoardState,
  action: BoardAction,
  opts: ApplyOptions,
): BoardState {
  switch (action.type) {
    case "title":
      return {
        ...state,
        title: { id: state.nextId, text: action.text, animated: opts.animated },
        nextId: state.nextId + 1,
      };
    case "text":
      return addItem(state, {
        kind: "text",
        id: state.nextId,
        zone: state.zone,
        text: action.text,
        role: "text",
        animated: opts.animated,
      });
    case "example":
      return addItem(
        { ...state, zone: "example" },
        {
          kind: "text",
          id: state.nextId,
          zone: "example",
          text: action.text ?? "",
          role: "example",
          animated: opts.animated,
        },
      );
    case "write":
      return applyWrite(state, action, opts);
    case "highlight":
    case "strike":
      return applyMark(state, action);
    case "annotate":
      return applyAnnotate(state, action, opts);
    case "plot":
      return applyPlot(state, action, opts);
    case "point":
      return applyPoint(state, action, opts);
    case "triangle":
      return applyTriangle(state, action, opts);
    case "label":
      return applyLabel(state, action);
    case "figure":
      return applyFigure(state, action, opts);
    case "reveal":
      return applyReveal(state, action, opts);
    case "clear":
      return { ...EMPTY_BOARD, nextId: state.nextId };
    case "pause":
      return state;
  }
}

/** Aplica todas as ações dos passos [0, n). Usado para pular para um passo. */
export function buildBoard(script: LessonScript, n: number): BoardState {
  let state = EMPTY_BOARD;
  const end = Math.max(0, Math.min(n, script.steps.length));
  for (let i = 0; i < end; i++) {
    for (const action of script.steps[i]?.do ?? []) {
      state = applyAction(state, action, { animated: false });
    }
  }
  return state;
}

function addItem(state: BoardState, item: BoardItem): BoardState {
  return { ...state, items: [...state.items, item], nextId: state.nextId + 1 };
}

function warn(state: BoardState, message: string): BoardState {
  return { ...state, warnings: [...state.warnings, message] };
}

function applyWrite(state: BoardState, a: ActionOf<"write">, opts: ApplyOptions): BoardState {
  const line: LineItem = {
    kind: "line",
    id: state.nextId,
    zone: state.zone,
    segments: parseMarks(a.latex),
    marks: {},
    emphasis: a.emphasis ?? false,
    notes: [],
    animated: opts.animated,
  };
  return { ...state, items: [...state.items, line], nextId: state.nextId + 1 };
}

/** Procura a marca mais recente com esse texto (de baixo para cima, como no protótipo). */
function findMark(
  items: BoardItem[],
  target: string,
): { itemIndex: number; segIndex: number } | null {
  const wanted = normalizeTarget(target);
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (item?.kind !== "line") continue;
    for (let s = item.segments.length - 1; s >= 0; s--) {
      if (item.segments[s]?.mark === wanted) return { itemIndex: i, segIndex: s };
    }
  }
  return null;
}

function applyMark(state: BoardState, a: ActionOf<"highlight"> | ActionOf<"strike">): BoardState {
  const found = findMark(state.items, a.target);
  if (!found) return warn(state, `Termo não encontrado na lousa: "${a.target}".`);

  const items = state.items.slice();
  const line = items[found.itemIndex] as LineItem;
  const prev = line.marks[found.segIndex] ?? { color: null, struck: false };
  const next: MarkState =
    a.type === "highlight" ? { ...prev, color: a.color ?? "amber" } : { ...prev, struck: true };
  items[found.itemIndex] = { ...line, marks: { ...line.marks, [found.segIndex]: next } };
  return { ...state, items };
}

function lastIndexOf<K extends BoardItem["kind"]>(items: BoardItem[], kind: K): number {
  for (let i = items.length - 1; i >= 0; i--) if (items[i]?.kind === kind) return i;
  return -1;
}

function applyAnnotate(state: BoardState, a: ActionOf<"annotate">, opts: ApplyOptions): BoardState {
  const idx = lastIndexOf(state.items, "line");
  if (idx < 0) return warn(state, "Anotação sem nenhuma linha escrita antes.");
  const items = state.items.slice();
  const line = items[idx] as LineItem;
  items[idx] = {
    ...line,
    notes: [...line.notes, { id: state.nextId, text: a.text, animated: opts.animated }],
  };
  return { ...state, items, nextId: state.nextId + 1 };
}

function applyPlot(state: BoardState, a: ActionOf<"plot">, opts: ApplyOptions): BoardState {
  const plot: PlotItem = {
    kind: "plot",
    id: state.nextId,
    zone: state.zone,
    fn: a.fn,
    bounds: plotBounds(a),
    points: [],
    animated: opts.animated,
  };
  return { ...state, items: [...state.items, plot], nextId: state.nextId + 1 };
}

function applyPoint(state: BoardState, a: ActionOf<"point">, opts: ApplyOptions): BoardState {
  const idx = lastIndexOf(state.items, "plot");
  if (idx < 0) return warn(state, "Nenhum gráfico para marcar o ponto.");
  const items = state.items.slice();
  const plot = items[idx] as PlotItem;
  const text = a.text ?? `(${formatNumber(a.x)}, ${formatNumber(a.y)})`;
  items[idx] = {
    ...plot,
    points: [...plot.points, { id: state.nextId, x: a.x, y: a.y, text, animated: opts.animated }],
  };
  return { ...state, items, nextId: state.nextId + 1 };
}

function applyTriangle(state: BoardState, a: ActionOf<"triangle">, opts: ApplyOptions): BoardState {
  const tri: TriangleItem = {
    kind: "triangle",
    id: state.nextId,
    zone: state.zone,
    a: a.a,
    b: a.b,
    labels: { a: a.labels?.a ?? "a", b: a.labels?.b ?? "b", c: a.labels?.c ?? "c" },
    changed: { a: false, b: false, c: false },
    animated: opts.animated,
  };
  return { ...state, items: [...state.items, tri], nextId: state.nextId + 1 };
}

function applyLabel(state: BoardState, a: ActionOf<"label">): BoardState {
  const idx = lastIndexOf(state.items, "triangle");
  if (idx < 0) return warn(state, "Nenhum triângulo para trocar o rótulo.");
  const items = state.items.slice();
  const tri = items[idx] as TriangleItem;
  items[idx] = {
    ...tri,
    labels: { ...tri.labels, [a.target]: a.text },
    changed: { ...tri.changed, [a.target]: true },
  };
  return { ...state, items };
}

function applyFigure(state: BoardState, a: ActionOf<"figure">, opts: ApplyOptions): BoardState {
  const fig: FigureItem = {
    kind: "figure",
    id: state.nextId,
    zone: state.zone,
    spec: specOf(a),
    labels: a.labels ?? {},
    reveals: [],
    animated: opts.animated,
  };
  return { ...state, items: [...state.items, fig], nextId: state.nextId + 1 };
}

function applyReveal(state: BoardState, a: ActionOf<"reveal">, opts: ApplyOptions): BoardState {
  const idx = lastIndexOf(state.items, "figure");
  if (idx < 0) return warn(state, "Nenhuma figura para destacar.");
  const items = state.items.slice();
  const fig = items[idx] as FigureItem;
  items[idx] = {
    ...fig,
    reveals: [
      ...fig.reveals,
      {
        id: state.nextId,
        element: a.element,
        text: a.text ?? null,
        color: a.color ?? "mint",
        animated: opts.animated,
      },
    ],
  };
  return { ...state, items, nextId: state.nextId + 1 };
}

/** Tempo de desenho de uma figura (sólidos têm mais linhas). */
export function figureDuration(kind: FigureSpec["kind"]): number {
  return SOLID_KINDS.includes(kind) ? 2600 : 1600;
}

/** Número com sinal de menos tipográfico e vírgula decimal. */
export function formatNumber(n: number): string {
  return String(n).replace("-", "−").replace(".", ",");
}

/* ------------------------------------------------------------------------- */
/* Tempos (ms a 1x). O player divide pela velocidade.                         */
/* ------------------------------------------------------------------------- */

/** Quantos "caracteres visíveis" a linha tem (comandos LaTeX contam pouco). */
export function visibleLength(latex: string): number {
  return latex
    .replace(/\[\[|\]\]/g, "")
    .replace(
      /\\(?:dfrac|frac|sqrt|text|quad|qquad|cdot|left|right|Rightarrow|pm|checkmark|;|,)/g,
      "x",
    )
    .replace(/[{}\s\\^_]/g, "").length;
}

export function writeDuration(latex: string): number {
  return Math.min(3600, 450 + visibleLength(latex) * 75);
}

/** Frases e títulos: escrita à mão um pouco mais rápida por letra. */
export function textDuration(text: string): number {
  return Math.min(3200, 400 + text.replace(/\$/g, "").length * 28);
}

export const DURATIONS = {
  highlight: 550,
  strike: 600,
  annotate: 750,
  plot: 1700,
  point: 650,
  triangle: 2800,
  label: 800,
  reveal: 800,
  /** O apagador passa na lousa. */
  clear: 1500,
  pauseDefault: 800,
  /** Respiro entre ações. */
  gap: 300,
} as const;

export function actionDuration(action: BoardAction): number {
  switch (action.type) {
    case "write":
      return writeDuration(action.latex);
    case "title":
    case "text":
      return textDuration(action.text);
    case "example":
      return textDuration(action.text ?? "Exemplo");
    case "pause":
      return action.ms ?? DURATIONS.pauseDefault;
    case "figure":
      return figureDuration(action.kind);
    default:
      return DURATIONS[action.type];
  }
}
