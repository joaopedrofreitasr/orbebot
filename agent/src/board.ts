import { llm } from "@livekit/agents";
import { z } from "zod";

/**
 * Ferramenta "lousa" da call: o Orbe manda ações semânticas (as mesmas da aula
 * por texto, docs/PRD.md §6) para o navegador do aluno, por RPC. O app confere
 * forma e matemática no servidor (mathjs) antes de desenhar e devolve
 * { ok } ou { ok: false, errors }.
 *
 * CALL_BOARD_RPC é cópia de lib/call/board-contract.ts (conferida por
 * lib/ai/persona-sync.test.ts). A validação fina fica no app; aqui o schema
 * só descreve as ações para o Claude.
 */
import { FIGURE_KINDS, MAX_PLAN_STEPS } from "./board-contract.js";

export { ACTION_TYPES, ATTR_LESSON_PLAN, CALL_BOARD_RPC } from "./board-contract.js";

/**
 * Ações por chamada. Pouco de cada vez para a lousa andar junto com a fala: com
 * 10, o Orbe mandava a aula inteira de uma vez e falava tudo depois (desincronizado).
 */
export const MAX_ACTIONS_PER_CALL = 5;

/** Tempo para o navegador conferir no servidor e responder. */
export const BOARD_RPC_TIMEOUT_MS = 8_000;

const num = z.number();
// z.union vira "anyOf" no JSON Schema (o mesmo formato que a aula por texto já usa).
const mathText = (max: number) =>
  z.string().describe(`Até ${max} caracteres; matemática entre $...$.`);

const action = z.union([
  z.object({
    type: z.literal("title"),
    text: z.string().describe("Tema escrito à mão no topo (até 40 caracteres)."),
  }),
  z.object({ type: z.literal("text"), text: mathText(120) }),
  z.object({
    type: z.literal("example"),
    text: mathText(160).optional().describe("Enunciado curto do exemplo (coluna da direita)."),
  }),
  z.object({
    type: z.literal("write"),
    latex: z
      .string()
      .describe(
        "Uma linha de fórmula em LaTeX simples. Marque termos com [[ ]] para destacar depois.",
      ),
    emphasis: z
      .boolean()
      .optional()
      .describe("Caixa de destaque: na fórmula principal e no resultado do exemplo."),
  }),
  z.object({
    type: z.literal("highlight"),
    target: z.string().describe("Texto exato de um termo marcado com [[ ]] numa linha já escrita."),
    color: z.enum(["amber", "coral", "mint"]).optional(),
  }),
  z.object({
    type: z.literal("strike"),
    target: z.string().describe("Texto exato de um termo marcado com [[ ]] numa linha já escrita."),
  }),
  z.object({
    type: z.literal("annotate"),
    text: z.string().describe("Anotação curta (até 40 caracteres) ao lado da última linha."),
  }),
  z.object({
    type: z.literal("plot"),
    fn: z
      .string()
      .describe(
        'y = fn(x) com x, números, + - * / ^, sin cos tan sqrt abs ln log exp, pi, e. Ex.: "x^2 - 4".',
      ),
    xmin: num.optional(),
    xmax: num.optional(),
    ymin: num.optional(),
    ymax: num.optional(),
  }),
  z.object({
    type: z.literal("point"),
    x: num,
    y: num,
    text: z.string().optional(),
  }),
  z.object({
    type: z.literal("triangle"),
    a: num.describe("Cateto a (maior que 0)."),
    b: num.describe("Cateto b (maior que 0)."),
    labels: z
      .object({ a: z.string().optional(), b: z.string().optional(), c: z.string().optional() })
      .optional(),
  }),
  z.object({
    type: z.literal("label"),
    target: z.enum(["a", "b", "c"]),
    text: z.string(),
  }),
  z.object({
    type: z.literal("figure"),
    kind: z.enum(FIGURE_KINDS).describe("Figura plana ou sólido 3D (a lousa faz a perspectiva)."),
    n: z.number().int().optional().describe("Lados da base: polygon 3-12; prism e pyramid 3-8."),
    side: num.optional(),
    width: num.optional(),
    height: num.optional(),
    depth: num.optional(),
    radius: num.optional(),
    a: num.optional(),
    b: num.optional(),
    c: num.optional(),
    degrees: num.optional(),
    labels: z
      .record(z.string(), z.string())
      .optional()
      .describe('Elemento -> rótulo curto sem LaTeX (ex.: {"height":"h = 4","side":"6"}).'),
  }),
  z.object({
    type: z.literal("reveal"),
    element: z.string().describe("Elemento da última figura (ex.: height, apothem, radius)."),
    text: z.string().optional(),
    color: z.enum(["amber", "coral", "mint"]).optional(),
  }),
  z.object({ type: z.literal("clear") }),
  z.object({ type: z.literal("pause"), ms: z.number().int().optional() }),
]);

/** Tipos descritos ao Claude (o teste confere com ACTION_TYPES). */
export const DESCRIBED_ACTION_TYPES = action.options.map((o) => o.shape.type.value);

export const boardToolParameters = z.object({
  actions: z
    .array(action)
    .min(1)
    .max(MAX_ACTIONS_PER_CALL)
    .describe(
      `De 1 a ${MAX_ACTIONS_PER_CALL} ações, executadas em ordem: só a parte que você vai explicar agora.`,
    ),
  check: z
    .object({
      variable: z.string().nullable().describe('Incógnita das contas (ex.: "x"), ou null.'),
      solutions: z.array(num).describe("Soluções reais da incógnita no exemplo; [] se não houver."),
      values: z
        .array(z.object({ name: z.string(), value: num }))
        .describe('Constantes usadas nas linhas (ex.: {"name":"a","value":1}; Δ é "Delta").'),
    })
    .optional()
    .describe(
      "Dados para o programa conferir as contas. Mande sempre que houver equação com incógnita ou constantes.",
    ),
  plan: z
    .object({
      steps: z
        .array(z.string())
        .optional()
        .describe(
          `Passos da explicação, de 2 a ${MAX_PLAN_STEPS}, com até 30 caracteres cada (ex.: ["Forma geral", "Bhaskara", "Exemplo resolvido", "Exercícios"]). Mande ao começar um assunto novo.`,
        ),
      current: z
        .number()
        .int()
        .describe("Índice (a partir de 0) do passo que você está explicando agora."),
    })
    .optional()
    .describe(
      'Plano da aula que o aluno vê ao lado da lousa. Atualize "current" ao passar para o próximo passo.',
    ),
});

export type BoardToolArgs = z.infer<typeof boardToolParameters>;

export const BOARD_UNAVAILABLE =
  "A lousa não está disponível agora. Continue explicando só por voz, sem citar a lousa.";

/** Traduz a resposta do navegador num texto curto para o Claude. */
export function describeBoardResult(raw: string, next = ""): string {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return BOARD_UNAVAILABLE;
  }
  const parsed = z
    .union([
      z.object({ ok: z.literal(true) }),
      z.object({ ok: z.literal(false), errors: z.array(z.string()) }),
    ])
    .safeParse(data);
  if (!parsed.success) return BOARD_UNAVAILABLE;
  if (parsed.data.ok) {
    return `Pronto: está aparecendo na lousa agora. Explique em voz só o que acabou de aparecer, em 2 a 4 frases, com calma e o porquê, apontando para a lousa, sem ler o LaTeX símbolo por símbolo. Não fale de nada que ainda não está na lousa. ${next || "Se ainda há o que mostrar, chame a lousa com a próxima parte; se a explicação acabou, pare e espere o aluno."}`;
  }
  const errors = parsed.data.errors.slice(0, 5).join("\n");
  return `A lousa recusou e nada apareceu. Corrija e chame a lousa de novo (uma vez); se não der, explique só por voz.\n${errors}`;
}

export type LessonPlanUpdate = NonNullable<BoardToolArgs["plan"]>;

/** Plano da aula mesclado com o anterior e limpo (só passos curtos, índice válido). */
export function mergeLessonPlan(
  prev: { steps: string[]; current: number } | null,
  update: LessonPlanUpdate,
): { steps: string[]; current: number } | null {
  const fresh = (update.steps ?? [])
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, MAX_PLAN_STEPS);
  const steps = fresh.length > 0 ? fresh : (prev?.steps ?? []);
  if (steps.length === 0) return null;
  const current = Math.min(Math.max(0, Math.trunc(update.current)), steps.length - 1);
  return { steps, current };
}

type NormalizedArgs =
  | {
      ok: true;
      args: BoardToolArgs | null;
      plan: LessonPlanUpdate | null;
      dropped: string[];
      /** Ações que passaram do limite por chamada e ficaram de fora. */
      cut: number;
    }
  | { ok: false; error: string };

const KNOWN_TYPES = new Set<string>(DESCRIBED_ACTION_TYPES);
const planUpdateSchema = boardToolParameters.shape.plan.unwrap();

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** "actions" às vezes chega como texto JSON: vira lista de novo. */
function asArray(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string") {
    try {
      const parsed: unknown = JSON.parse(v);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Arruma deslizes comuns do modelo antes de validar, para um detalhe não
 * derrubar a lousa inteira (visto nos registros: {"type":"plan"} dentro de
 * "actions" fazia a lousa recusar tudo e o Orbe seguir só por voz):
 * - "plan" dentro de "actions" vira o plano da aula;
 * - ações de tipo desconhecido são descartadas (e o Orbe é avisado);
 * - "actions" em texto JSON vira lista.
 * Ação de tipo conhecido com campo errado continua sendo recusada, com motivo curto.
 */
export function normalizeBoardArgs(raw: unknown): NormalizedArgs {
  if (!isRecord(raw)) return { ok: false, error: 'mande um objeto com "actions".' };
  let plan: LessonPlanUpdate | null = null;
  const planParsed = planUpdateSchema.safeParse(raw.plan);
  if (planParsed.success) plan = planParsed.data;

  const actions: unknown[] = [];
  const dropped: string[] = [];
  for (const item of asArray(raw.actions)) {
    const type = isRecord(item) && typeof item.type === "string" ? item.type : "?";
    if (type === "plan") {
      const fromAction = planUpdateSchema.safeParse(item);
      if (!plan && fromAction.success) plan = fromAction.data;
      continue;
    }
    if (!KNOWN_TYPES.has(type)) {
      dropped.push(type);
      continue;
    }
    actions.push(item);
  }

  if (actions.length === 0) return { ok: true, args: null, plan, dropped, cut: 0 };

  // Aula inteira num pedido só: aparece a primeira parte; o Orbe manda o resto depois.
  const cut = Math.max(0, actions.length - MAX_ACTIONS_PER_CALL);
  const parsed = boardToolParameters.safeParse({
    actions: actions.slice(0, MAX_ACTIONS_PER_CALL),
    check: raw.check ?? undefined,
  });
  if (parsed.success) return { ok: true, args: parsed.data, plan, dropped, cut };

  const problems = new Set<string>();
  for (const issue of parsed.error.issues) {
    if (issue.path[0] === "actions" && typeof issue.path[1] === "number") {
      const n = issue.path[1];
      const item = actions[n];
      const type = isRecord(item) ? String(item.type) : "?";
      problems.add(`ação ${n + 1} ("${type}") com campos errados ou faltando.`);
    } else if (issue.path[0] === "check") {
      problems.add('"check" fora do formato: mande variable, solutions e values.');
    } else {
      problems.add(issue.message);
    }
    if (problems.size >= 3) break;
  }
  return { ok: false, error: [...problems].join(" ") };
}

/** O que o Orbe faz depois de explicar o que apareceu: o resto cortado ou o próximo passo do plano. */
export function nextHint(cut: number, plan: { steps: string[]; current: number } | null): string {
  if (cut > 0) {
    return `Só as primeiras ${MAX_ACTIONS_PER_CALL} ações apareceram (faltaram ${cut}). Explique essas e depois mande o resto numa nova chamada da lousa, em partes de até ${MAX_ACTIONS_PER_CALL}.`;
  }
  if (!plan) return "";
  const step = plan.steps[plan.current];
  const following = plan.steps[plan.current + 1];
  if (!following) {
    return `Vocês estão no último passo do plano ("${step}"). Se ainda há o que mostrar dele, chame a lousa com a próxima parte; se acabou, pare e espere o aluno.`;
  }
  return `Depois de explicar, chame a lousa com a próxima parte de "${step}" ou, se ele acabou, com o próximo passo do plano, "${following}" (mande "plan": {"current": ${plan.current + 1}}). Se a coluna já estiver cheia, comece o passo novo com "clear" e "title".`;
}

/** Lista curta dos tipos válidos, para o Orbe corrigir um pedido recusado. */
const VALID_TYPES_HINT = `Tipos válidos de ação: ${DESCRIBED_ACTION_TYPES.join(", ")}. O plano da aula vai no campo "plan", fora de "actions".`;

/** Esquema da ferramenta em JSON (a validação é feita em normalizeBoardArgs). */
const BOARD_TOOL_SCHEMA = llm.toJsonSchema(boardToolParameters, false);

/**
 * Cria a ferramenta. `send` entrega o pedido ao navegador do aluno (RPC);
 * `onPlan` recebe o plano da aula, quando vier junto.
 */
export function createBoardTool(
  send: (payload: string) => Promise<string>,
  plan?: {
    onPlan: (plan: LessonPlanUpdate) => void;
    /** Plano atual (depois de aplicar a atualização), para dizer qual é o próximo passo. */
    current: () => { steps: string[]; current: number } | null;
  },
) {
  return llm.tool({
    description:
      "Escreve e desenha na lousa que o aluno está vendo: contas, passos, destaques, gráficos, figuras planas e sólidos 3D (cubo, prisma, pirâmide, cilindro, cone, esfera...). Use antes de explicar em voz. O app confere a matemática e recusa linhas ou rótulos errados.",
    parameters: BOARD_TOOL_SCHEMA,
    execute: async (raw: unknown, { ctx }) => {
      // Espera o Orbe terminar de falar o que disse antes desta chamada. Sem isso, a
      // lousa andava uma parte à frente da fala: ele ainda explicava o triângulo
      // e a lousa já tinha apagado e escrito a fórmula (visto nos registros).
      await ctx.waitForPlayout().catch(() => undefined);
      const norm = normalizeBoardArgs(raw);
      if (!norm.ok) {
        return `A lousa recusou e nada apareceu: ${norm.error} ${VALID_TYPES_HINT} Corrija e chame a lousa de novo.`;
      }
      if (norm.plan) plan?.onPlan(norm.plan);
      if (!norm.args) {
        return norm.plan
          ? "Plano da aula atualizado. Siga a explicação."
          : `Nada para escrever. ${VALID_TYPES_HINT}`;
      }
      const note =
        norm.dropped.length > 0
          ? ` (Ignorei ações de tipo desconhecido: ${norm.dropped.slice(0, 3).join(", ")}. ${VALID_TYPES_HINT})`
          : "";
      try {
        const next = nextHint(norm.cut, plan?.current() ?? null);
        return describeBoardResult(await send(JSON.stringify(norm.args)), next) + note;
      } catch {
        return BOARD_UNAVAILABLE;
      }
    },
  });
}
