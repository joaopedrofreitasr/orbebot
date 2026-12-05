import { z } from "zod";
import {
  FIGURE_ELEMENTS,
  FIGURE_FIELDS,
  FIGURE_FIELDS_ALL,
  FIGURE_KINDS,
  type FigureKind,
  sidesRange,
} from "./figures";
import { hasUnbalancedMarks, markTargets, normalizeTarget } from "./marks";
import { checkPlotFn } from "./plot-fn";

/**
 * Contrato do roteiro da lousa (docs/PRD.md, seção 6).
 * O Claude NUNCA manda coordenadas de layout: objetos estritos recusam campos
 * extras (ex.: "x" num "write"). Só o front-end decide layout e animação.
 */

/** Marca mensagens que já são frases completas (sem "campo" na frente). */
const SENTENCE = { sentence: true } as const;

const finite = z.number().refine(Number.isFinite, "precisa ser um número finito");
const coord = finite.refine((v) => Math.abs(v) <= 1000, "precisa estar entre −1000 e 1000");
const shortText = (max: number) =>
  z.string().trim().min(1, "não pode ficar vazio").max(max, `passa de ${max} caracteres`);

export const HIGHLIGHT_COLORS = ["amber", "coral", "mint"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];

const writeAction = z.strictObject({
  type: z.literal("write"),
  latex: shortText(300).refine((v) => !hasUnbalancedMarks(v), "tem [[ ou ]] sem par"),
  emphasis: z.boolean().optional(),
});

/** Número de "$" par: o texto alterna entre frase e matemática ($...$). */
function balancedDollars(v: string): boolean {
  return (v.match(/\$/g)?.length ?? 0) % 2 === 0;
}

/** Título escrito à mão no topo da lousa (um por lousa; o novo substitui). */
const titleAction = z.strictObject({
  type: z.literal("title"),
  text: shortText(60),
});

/** Frase curta de explicação, com matemática entre $...$ (ex.: "com $a \\neq 0$"). */
const textAction = z.strictObject({
  type: z.literal("text"),
  text: shortText(180).refine(balancedDollars, "tem $ sem par (a matemática vai entre $...$)"),
});

/** Abre a coluna de exemplo (à direita), com o enunciado opcional. */
const exampleAction = z.strictObject({
  type: z.literal("example"),
  text: shortText(160)
    .refine(balancedDollars, "tem $ sem par (a matemática vai entre $...$)")
    .optional(),
});

const highlightAction = z.strictObject({
  type: z.literal("highlight"),
  target: shortText(120),
  color: z.enum(HIGHLIGHT_COLORS).optional(),
});

const strikeAction = z.strictObject({
  type: z.literal("strike"),
  target: shortText(120),
});

const annotateAction = z.strictObject({
  type: z.literal("annotate"),
  text: shortText(80),
});

const plotAction = z
  .strictObject({
    type: z.literal("plot"),
    fn: z.string().trim().min(1, "não pode ficar vazio").max(120, "passa de 120 caracteres"),
    xmin: coord.optional(),
    xmax: coord.optional(),
    ymin: coord.optional(),
    ymax: coord.optional(),
  })
  .superRefine((a, ctx) => {
    const fn = checkPlotFn(a.fn);
    if (!fn.ok)
      ctx.addIssue({
        code: "custom",
        path: ["fn"],
        message: `função do gráfico inválida: ${fn.message}`,
        params: SENTENCE,
      });
    const b = plotBounds(a);
    if (b.xmin >= b.xmax)
      ctx.addIssue({
        code: "custom",
        path: ["xmax"],
        message: "xmax precisa ser maior que xmin",
        params: SENTENCE,
      });
    if (b.ymin >= b.ymax)
      ctx.addIssue({
        code: "custom",
        path: ["ymax"],
        message: "ymax precisa ser maior que ymin",
        params: SENTENCE,
      });
  });

const pointAction = z.strictObject({
  type: z.literal("point"),
  x: coord,
  y: coord,
  text: shortText(30).optional(),
});

const triangleAction = z.strictObject({
  type: z.literal("triangle"),
  a: finite.refine((v) => v > 0 && v <= 1000, "precisa ser maior que 0 e no máximo 1000"),
  b: finite.refine((v) => v > 0 && v <= 1000, "precisa ser maior que 0 e no máximo 1000"),
  labels: z
    .strictObject({
      a: shortText(12).optional(),
      b: shortText(12).optional(),
      c: shortText(12).optional(),
    })
    .optional(),
});

const labelAction = z.strictObject({
  type: z.literal("label"),
  target: z.enum(["a", "b", "c"]),
  text: shortText(12),
});

const measure = finite.refine(
  (v) => v > 0 && v <= 1000,
  "precisa ser maior que 0 e no máximo 1000",
);

/**
 * Figura plana ou sólido 3D. Só tipo, medidas e rótulos: o desenho (perspectiva,
 * arestas escondidas, posição dos rótulos) é calculado pela lousa.
 */
const figureAction = z
  .strictObject({
    type: z.literal("figure"),
    kind: z.enum(FIGURE_KINDS),
    n: z.number().int().optional(),
    side: measure.optional(),
    width: measure.optional(),
    height: measure.optional(),
    depth: measure.optional(),
    radius: measure.optional(),
    a: measure.optional(),
    b: measure.optional(),
    c: measure.optional(),
    degrees: finite.refine((v) => v > 0 && v < 360, "precisa estar entre 0 e 360").optional(),
    labels: z.record(z.string(), shortText(16)).optional(),
  })
  .superRefine((f, ctx) => {
    const fields = FIGURE_FIELDS[f.kind];
    for (const field of FIGURE_FIELDS_ALL) {
      const has = f[field] !== undefined;
      if (fields.includes(field) && !has)
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: `falta a medida "${field}" (${f.kind} usa: ${fields.join(", ")})`,
          params: SENTENCE,
        });
      if (!fields.includes(field) && has)
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: `"${field}" não se aplica a ${f.kind} (use: ${fields.join(", ")})`,
          params: SENTENCE,
        });
    }
    if (f.n !== undefined && fields.includes("n")) {
      const [lo, hi] = sidesRange(f.kind);
      if (f.n < lo || f.n > hi)
        ctx.addIssue({
          code: "custom",
          path: ["n"],
          message: `n precisa estar entre ${lo} e ${hi} para ${f.kind}`,
          params: SENTENCE,
        });
    }
    if (f.kind === "triangle" && f.a && f.b && f.c) {
      const [x, y, z] = [f.a, f.b, f.c].sort((p, q) => p - q) as [number, number, number];
      if (x + y <= z * (1 + 1e-9))
        ctx.addIssue({
          code: "custom",
          path: ["c"],
          message:
            "esses três lados não formam um triângulo (cada lado precisa ser menor que a soma dos outros dois)",
          params: SENTENCE,
        });
    }
    for (const key of Object.keys(f.labels ?? {})) {
      if (!FIGURE_ELEMENTS[f.kind].includes(key))
        ctx.addIssue({
          code: "custom",
          path: ["labels", key],
          message: `${f.kind} não tem o elemento "${key}" (use: ${FIGURE_ELEMENTS[f.kind].join(", ")})`,
          params: SENTENCE,
        });
    }
  });

/** Destaca (desenha em cor) um elemento da última figura, com rótulo opcional. */
const revealAction = z.strictObject({
  type: z.literal("reveal"),
  element: shortText(20),
  text: shortText(16).optional(),
  color: z.enum(HIGHLIGHT_COLORS).optional(),
});

const clearAction = z.strictObject({ type: z.literal("clear") });

const pauseAction = z.strictObject({
  type: z.literal("pause"),
  ms: z.number().int().min(0).max(5000).optional(),
});

export const actionSchema = z.discriminatedUnion("type", [
  titleAction,
  textAction,
  exampleAction,
  writeAction,
  highlightAction,
  strikeAction,
  annotateAction,
  plotAction,
  pointAction,
  triangleAction,
  labelAction,
  figureAction,
  revealAction,
  clearAction,
  pauseAction,
]);

export const ACTION_TYPES = [
  "title",
  "text",
  "example",
  "write",
  "highlight",
  "strike",
  "annotate",
  "plot",
  "point",
  "triangle",
  "label",
  "figure",
  "reveal",
  "clear",
  "pause",
] as const;

export const stepSchema = z.strictObject({
  say: shortText(400),
  plan_index: z.number().int().min(0).optional(),
  do: z.array(actionSchema).max(10, "no máximo 10 ações por passo"),
});

export const lessonScriptSchema = z
  .strictObject({
    title: shortText(120),
    plan: z.array(shortText(80)).max(10, "no máximo 10 etapas no plano").default([]),
    steps: z
      .array(stepSchema)
      .min(1, "precisa de pelo menos um passo")
      .max(40, "no máximo 40 passos"),
  })
  .superRefine(checkCoherence);

export type BoardAction = z.infer<typeof actionSchema>;
export type LessonStep = z.infer<typeof stepSchema>;
export type LessonScript = z.infer<typeof lessonScriptSchema>;
export type ActionOf<T extends BoardAction["type"]> = Extract<BoardAction, { type: T }>;

export type PlotBounds = { xmin: number; xmax: number; ymin: number; ymax: number };

export function plotBounds(a: {
  xmin?: number;
  xmax?: number;
  ymin?: number;
  ymax?: number;
}): PlotBounds {
  return { xmin: a.xmin ?? -5, xmax: a.xmax ?? 5, ymin: a.ymin ?? -5, ymax: a.ymax ?? 5 };
}

/**
 * Regras que dependem da ordem dos passos (simula a lousa sem desenhar):
 * alvo de highlight/strike precisa ter sido marcado antes (e não apagado);
 * point exige gráfico; label exige triângulo; plan_index precisa existir.
 */
function checkCoherence(script: z.output<typeof lessonScriptSchema>, ctx: z.RefinementCtx): void {
  let marks = new Set<string>();
  let hasPlot = false;
  let hasTriangle = false;
  let figure: FigureKind | null = null;

  script.steps.forEach((step, i) => {
    if (step.plan_index !== undefined && step.plan_index >= script.plan.length) {
      ctx.addIssue({
        code: "custom",
        path: ["steps", i, "plan_index"],
        message:
          script.plan.length === 0
            ? "aponta para o plano, mas o roteiro não tem plano"
            : `aponta para a etapa ${step.plan_index + 1}, mas o plano só tem ${script.plan.length}`,
      });
    }

    step.do.forEach((action, j) => {
      const path = ["steps", i, "do", j];
      switch (action.type) {
        case "write":
          for (const m of markTargets(action.latex)) marks.add(m);
          break;
        case "highlight":
        case "strike":
          if (!marks.has(normalizeTarget(action.target))) {
            ctx.addIssue({
              code: "custom",
              path: [...path, "target"],
              message: `"${action.target}" não foi marcado com [[ ]] em nenhuma linha anterior`,
              params: SENTENCE,
            });
          }
          break;
        case "plot":
          hasPlot = true;
          break;
        case "point":
          if (!hasPlot)
            ctx.addIssue({
              code: "custom",
              path,
              message: "precisa de um gráfico (plot) antes",
              params: SENTENCE,
            });
          break;
        case "triangle":
          hasTriangle = true;
          break;
        case "label":
          if (!hasTriangle)
            ctx.addIssue({
              code: "custom",
              path,
              message: "precisa de um triângulo antes",
              params: SENTENCE,
            });
          break;
        case "figure":
          figure = action.kind;
          break;
        case "reveal":
          if (!figure)
            ctx.addIssue({
              code: "custom",
              path,
              message: "precisa de uma figura (figure) antes",
              params: SENTENCE,
            });
          else if (!FIGURE_ELEMENTS[figure].includes(action.element))
            ctx.addIssue({
              code: "custom",
              path: [...path, "element"],
              message: `a última figura (${figure}) não tem "${action.element}" (use: ${FIGURE_ELEMENTS[figure].join(", ")})`,
              params: SENTENCE,
            });
          break;
        case "clear":
          marks = new Set();
          hasPlot = false;
          hasTriangle = false;
          figure = null;
          break;
        case "annotate":
        case "pause":
        case "title":
        case "text":
        case "example":
          break;
      }
    });
  });
}

/* ------------------------------------------------------------------------- */
/* Mensagens de erro amigáveis                                               */
/* ------------------------------------------------------------------------- */

export type ParseResult = { ok: true; script: LessonScript } | { ok: false; errors: string[] };

/** Valida um roteiro (objeto já parseado). Nunca lança. */
export function parseLessonScript(input: unknown): ParseResult {
  const result = lessonScriptSchema.safeParse(input);
  if (result.success) return { ok: true, script: result.data };
  return { ok: false, errors: formatIssues(result.error.issues, input) };
}

/** Valida um roteiro vindo como texto JSON (editor da demo, resposta da IA). */
export function parseLessonScriptJson(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "";
    return {
      ok: false,
      errors: [`JSON inválido: confira vírgulas, aspas e chaves. ${detail}`.trim()],
    };
  }
  return parseLessonScript(data);
}

function at(obj: unknown, path: ReadonlyArray<PropertyKey>): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<PropertyKey, unknown>)[key];
  }
  return cur;
}

function describeLocation(
  path: ReadonlyArray<PropertyKey>,
  input: unknown,
): { where: string; field: string | null } {
  const parts: string[] = [];
  let field: string | null = null;
  if (path[0] === "steps" && typeof path[1] === "number") {
    parts.push(`Passo ${path[1] + 1}`);
    if (path[2] === "do" && typeof path[3] === "number") {
      const type = at(input, path.slice(0, 4).concat("type"));
      parts.push(`ação ${path[3] + 1}${typeof type === "string" ? ` (${type})` : ""}`);
      field = path[4] !== undefined ? String(path[4]) : null;
    } else if (path[2] !== undefined) {
      field = String(path[2]);
    }
  } else if (path[0] === "plan" && typeof path[1] === "number") {
    parts.push(`Plano, etapa ${path[1] + 1}`);
  } else if (path[0] !== undefined) {
    field = String(path[0]);
  }
  return { where: parts.length > 0 ? parts.join(", ") : "Roteiro", field };
}

function formatIssues(issues: ReadonlyArray<z.core.$ZodIssue>, input: unknown): string[] {
  const out: string[] = [];
  for (const issue of issues) {
    const { where, field } = describeLocation(issue.path, input);
    const value = at(input, issue.path);
    let message: string;

    if (issue.code === "invalid_type" && value === undefined) {
      message = `falta o campo "${field ?? "?"}"`;
    } else if (issue.code === "invalid_type") {
      message = `"${field ?? "valor"}" tem o tipo errado (esperado: ${translateType(issue.expected)})`;
    } else if (issue.code === "unrecognized_keys") {
      message = `campo não permitido: ${issue.keys.map((k) => `"${k}"`).join(", ")} (a lousa decide o layout)`;
    } else if (issue.code === "invalid_union" && field === "type") {
      const type = at(input, issue.path);
      message = `tipo de ação desconhecido ${JSON.stringify(type)}. Use: ${ACTION_TYPES.join(", ")}`;
    } else if (issue.code === "invalid_union") {
      const type = at(input, [...issue.path, "type"]);
      message =
        type === undefined
          ? `a ação precisa de "type" (${ACTION_TYPES.join(", ")})`
          : `tipo de ação desconhecido ${JSON.stringify(type)}. Use: ${ACTION_TYPES.join(", ")}`;
    } else if (issue.code === "invalid_value" && field === "color") {
      message = `cor inválida. Use: ${HIGHLIGHT_COLORS.join(", ")}`;
    } else if (issue.code === "invalid_value" && field === "target") {
      message = `no "label", o alvo precisa ser "a", "b" ou "c"`;
    } else if (issue.code === "too_small" && issue.origin === "number") {
      message = `"${field ?? "valor"}" é pequeno demais`;
    } else if (issue.code === "too_big" && issue.origin === "number") {
      message = `"${field ?? "valor"}" é grande demais`;
    } else if (issue.code === "custom" && issue.params?.sentence === true) {
      message = issue.message;
    } else {
      message = field ? `"${field}" ${issue.message}` : issue.message;
    }

    const line = `${where}: ${message.replace(/\.+$/, "")}.`;
    if (!out.includes(line)) out.push(line);
  }
  return out;
}

function translateType(t: string): string {
  const map: Record<string, string> = {
    string: "texto",
    number: "número",
    boolean: "true ou false",
    array: "lista",
    object: "objeto",
  };
  return map[t] ?? t;
}
