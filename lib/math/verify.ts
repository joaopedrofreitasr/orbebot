import { all, create, type MathNode } from "mathjs";
import { z } from "zod";
import { type FigureSpec, specOf } from "@/components/whiteboard/figures";
import type { LessonScript } from "@/components/whiteboard/schema";
import { checkFigureLabel } from "./figure-labels";
import {
  latexToParts,
  LatexConvertError,
  varName,
  type Part,
  type Relation,
} from "./latex-to-mathjs";

/**
 * Conferência matemática das aulas geradas (CLAUDE.md §5).
 *
 * O Claude devolve, junto com o roteiro, um bloco `check` (só para o servidor):
 *   - variable/solutions: a incógnita e as soluções (ex.: x, [2, 3]);
 *   - values: constantes da aula (ex.: a = 3, b = 4, c = 5);
 *   - final: o resultado final a conferir.
 *
 * Cada linha "write" é convertida para mathjs e conferida:
 *   - sem incógnita: os dois lados precisam ser iguais;
 *   - com incógnita: a linha precisa valer para alguma das soluções
 *     (transformações equivalentes preservam as raízes) ou ser uma identidade
 *     (vale para qualquer x, como numa fatoração).
 * Linhas com símbolos desconhecidos (fórmulas gerais como ax² + bx + c = 0)
 * não têm como ser conferidas e são puladas.
 */

const math = create(all, { predictable: true });

export const finalCheckSchema = z.strictObject({
  kind: z.enum(["solve", "identity", "value", "none"]),
  latex: z.string().max(300),
  value: z.number().nullable(),
});

export const mathCheckSchema = z.strictObject({
  variable: z
    .string()
    .regex(/^[a-zA-Z](?:_[a-zA-Z0-9]+)?$/)
    .nullable(),
  solutions: z.array(z.number()).max(10),
  values: z
    .array(
      z.strictObject({
        name: z.string().regex(/^\\?[a-zA-Z]+(?:_[a-zA-Z0-9]+)?$/),
        value: z.number(),
      }),
    )
    .max(20),
  final: finalCheckSchema,
});

export type MathCheck = z.infer<typeof mathCheckSchema>;

export type LineIssue = { step: number; latex: string; reason: string };

export type VerifyResult = {
  ok: boolean;
  /** Problemas encontrados (vão para o Claude refazer). */
  issues: LineIssue[];
  stats: { checked: number; skipped: number; unparsed: number };
};

const SAMPLE_POINTS = [1.37, -2.71, 3.14159, 0.5];
const MAX_UNPARSED_RATIO = 0.5;

type Scope = Record<string, number>;

function tolerance(rel: Relation): number {
  return rel === "≈" ? 0.02 : 1e-6;
}

function close(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

const compiled = new Map<string, ReturnType<MathNode["compile"]>>();

function evaluate(expr: string, scope: Scope): number | null {
  try {
    let code = compiled.get(expr);
    if (!code) {
      code = math.parse(expr).compile();
      compiled.set(expr, code);
    }
    const v: unknown = code.evaluate({ ...scope });
    return typeof v === "number" && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Nomes de variáveis usados (sem as funções). */
function symbolsOf(expr: string): string[] {
  const names = new Set<string>();
  try {
    math.parse(expr).traverse((node, path, parent) => {
      if (node.type === "SymbolNode" && !(parent?.type === "FunctionNode" && path === "fn")) {
        names.add((node as unknown as { name: string }).name);
      }
    });
  } catch {
    // Trecho que o mathjs não lê (ex.: "(a \neq 0)"): sem variáveis; a conta é pulada.
  }
  return [...names];
}

function relationHolds(rel: Relation, a: number, b: number): boolean | null {
  switch (rel) {
    case "=":
    case "≈":
      return close(a, b, tolerance(rel));
    default:
      return null; // desigualdades não são conferidas
  }
}

/** Todas as relações da variante valem com esse escopo? null = não deu para avaliar. */
function variantHolds(sides: string[], relations: Relation[], scope: Scope): boolean | null {
  const values = sides.map((s) => evaluate(s, scope));
  if (values.some((v) => v === null)) return null;
  for (let k = 0; k < relations.length; k++) {
    const r = relationHolds(relations[k] as Relation, values[k] as number, values[k + 1] as number);
    if (r === null) return null;
    if (!r) return false;
  }
  return true;
}

function partHolds(part: Part, scopes: Scope[]): boolean | null {
  let anyEvaluated = false;
  for (const scope of scopes) {
    for (const sides of part.variants) {
      const r = variantHolds(sides, part.relations, scope);
      if (r === true) return true;
      if (r === false) anyEvaluated = true;
    }
  }
  return anyEvaluated ? false : null;
}

function isIdentity(part: Part, base: Scope, v: string): boolean {
  const sides = part.variants[0];
  if (!sides) return false;
  return SAMPLE_POINTS.every(
    (p) => variantHolds(sides, part.relations, { ...base, [v]: p }) === true,
  );
}

type Context = { base: Scope; variable: string | null; solutions: number[] };

function buildContext(check: MathCheck): Context {
  const base: Scope = {};
  for (const { name, value } of check.values) base[varName(name)] = value;
  return {
    base,
    variable: check.variable ? varName(check.variable) : null,
    solutions: check.solutions,
  };
}

/** Confere uma parte. "skip" quando há símbolos desconhecidos ou nada a conferir. */
function checkPart(part: Part, ctx: Context): "ok" | "fail" | "skip" {
  if (!part.relations.some((r) => r === "=" || r === "≈")) return "skip";
  const symbols = new Set(part.variants.flat().flatMap(symbolsOf));
  symbols.delete("pi");
  const usesVariable = ctx.variable !== null && symbols.has(ctx.variable);
  if (ctx.variable) symbols.delete(ctx.variable);
  for (const s of symbols) if (!(s in ctx.base)) return "skip";

  if (!usesVariable) {
    const r = partHolds(part, [ctx.base]);
    return r === null ? "skip" : r ? "ok" : "fail";
  }
  const v = ctx.variable as string;
  const scopes = ctx.solutions.map((s) => ({ ...ctx.base, [v]: s }));
  const r = partHolds(part, scopes);
  if (r === true || isIdentity(part, ctx.base, v)) return "ok";
  return r === null && ctx.solutions.length === 0 ? "skip" : "fail";
}

function checkFinal(check: MathCheck, ctx: Context): string | null {
  const { kind, latex, value } = check.final;
  if (kind === "none") return null;
  let parts: Part[];
  try {
    parts = latexToParts(latex);
  } catch (err) {
    return `o resultado final "${latex}" não pôde ser lido (${err instanceof Error ? err.message : "erro"}).`;
  }
  const part = parts[0];
  if (parts.length !== 1 || !part)
    return `o resultado final "${latex}" deve ser uma única expressão.`;

  if (kind === "value") {
    if (value === null) return "faltou o valor do resultado final.";
    const sides = part.variants[0] ?? [];
    const expr = sides[sides.length - 1];
    const got = expr === undefined ? null : evaluate(expr, ctx.base);
    if (got === null) return `o resultado final "${latex}" não pôde ser calculado.`;
    return close(got, value, 1e-6) ? null : `"${latex}" dá ${got}, não ${value}.`;
  }

  if (!part.relations.includes("=")) return `o resultado final "${latex}" precisa ser uma equação.`;
  if (!ctx.variable) return "faltou a incógnita (variable) do resultado final.";
  const v = ctx.variable;

  if (kind === "identity") {
    return isIdentity(part, ctx.base, v)
      ? null
      : `"${latex}" não é verdadeira para todo ${check.variable}.`;
  }

  // solve
  if (ctx.solutions.length === 0) return "faltaram as soluções do resultado final.";
  for (const s of ctx.solutions) {
    if (partHolds(part, [{ ...ctx.base, [v]: s }]) !== true) {
      return `${check.variable} = ${s} não satisfaz "${latex}".`;
    }
  }
  return null;
}

/** Trechos de matemática ($...$) de uma frase. */
export function inlineMath(text: string): string[] {
  return text
    .split("$")
    .filter((_, i) => i % 2 === 1)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * A frase avisa que a conta é uma contradição (sistema impossível, "0 = 3",
 * redução ao absurdo)? Olha só o texto fora do $...$.
 */
export function declaresContradiction(text: string): boolean {
  const prose = text
    .split("$")
    .filter((_, i) => i % 2 === 0)
    .join(" ");
  return /absurd|contradi|imposs[ií]v|sem solu[cç]|nenhuma solu[cç]|falsa|falso|\bSI\b/i.test(
    prose,
  );
}

/** Igualdade só com números (sem letras nem comandos), ex.: "0 = 3". */
function constantOnly(latex: string): boolean {
  return !/[a-zA-Z\\]/.test(latex);
}

/** Confere toda a matemática da aula. Nunca lança. */
export function verifyLesson(
  script: LessonScript,
  check: MathCheck,
  /** Passos antes deste já foram conferidos (call): só acompanham as figuras. */
  opts: {
    fromStep?: number;
    /**
     * O último passo é o exercício do aluno ("sua vez"): o enunciado é uma
     * equação a resolver, não uma conta do Orbe, então não é conferido.
     */
    exerciseLast?: boolean;
  } = {},
): VerifyResult {
  const fromStep = opts.fromStep ?? 0;
  const exerciseStep = opts.exerciseLast ? script.steps.length - 1 : -1;
  const ctx = buildContext(check);
  const issues: LineIssue[] = [];
  let checked = 0;
  let skipped = 0;
  let unparsed = 0;
  let equationLines = 0;

  let figure: FigureSpec | null = null;
  script.steps.forEach((step, i) => {
    const fresh = i >= fromStep && i !== exerciseStep;
    for (const action of step.do) {
      // Figuras: rótulos com número precisam bater com a geometria.
      if (action.type === "figure") {
        const spec = specOf(action);
        figure = spec;
        if (!fresh) continue;
        for (const [element, text] of Object.entries(action.labels ?? {})) {
          const problem = checkFigureLabel(spec, element, text);
          if (problem) issues.push({ step: i + 1, latex: text, reason: problem });
        }
        continue;
      }
      if (action.type === "reveal") {
        if (fresh && figure && action.text) {
          const problem = checkFigureLabel(figure, action.element, action.text);
          if (problem) issues.push({ step: i + 1, latex: action.text, reason: problem });
        }
        continue;
      }
      if (action.type === "clear") figure = null;
      // Frases e enunciados: a matemática entre $...$ também é conferida.
      if ((action.type === "text" || action.type === "example") && fresh && action.text) {
        const contradiction = declaresContradiction(action.text);
        for (const latex of inlineMath(action.text)) {
          if (!/[=≈<>]|\\approx|\\neq|\\leq|\\geq/.test(latex)) continue;
          // "0 = 3" numa frase que diz que é absurdo: falso de propósito.
          if (contradiction && constantOnly(latex)) {
            skipped++;
            continue;
          }
          let parts: Part[];
          try {
            parts = latexToParts(latex);
          } catch (err) {
            if (!(err instanceof LatexConvertError)) throw err;
            continue; // definição em texto livre: não conta como linha de conta
          }
          for (const part of parts) {
            const r = checkPart(part, ctx);
            if (r === "skip") skipped++;
            else checked++;
            if (r === "fail") {
              issues.push({ step: i + 1, latex, reason: "a conta desta frase não confere" });
            }
          }
        }
        continue;
      }
      if (action.type !== "write" || !fresh) continue;
      if (/[=≈]|\\approx/.test(action.latex)) equationLines++;
      let parts: Part[];
      try {
        parts = latexToParts(action.latex);
      } catch (err) {
        if (!(err instanceof LatexConvertError)) throw err;
        unparsed++;
        continue;
      }
      // Regra com conclusão em palavras ("\Delta = 0 \Rightarrow \text{uma raiz}"):
      // a parte da esquerda é uma condição, não uma conta.
      if (/\\Rightarrow\s*\\text\s*\{/.test(action.latex)) {
        skipped++;
        continue;
      }
      for (const part of parts) {
        const r = checkPart(part, ctx);
        if (r === "skip") skipped++;
        else checked++;
        if (r === "fail") {
          issues.push({
            step: i + 1,
            latex: action.latex,
            reason: "a conta desta linha não confere",
          });
        }
      }
    }
  });

  if (equationLines > 0 && unparsed / equationLines > MAX_UNPARSED_RATIO) {
    issues.push({
      step: 0,
      latex: "",
      reason:
        "muitas linhas usam LaTeX fora do subconjunto aceito; use só frações, raízes, potências e operações básicas",
    });
  }

  const finalIssue = checkFinal(check, ctx);
  if (finalIssue) issues.push({ step: 0, latex: check.final.latex, reason: finalIssue });

  return { ok: issues.length === 0, issues, stats: { checked, skipped, unparsed } };
}

/** Texto curto dos problemas, para pedir ao Claude que refaça. */
export function describeIssues(issues: LineIssue[]): string {
  return issues
    .map((i) => (i.step > 0 ? `- Passo ${i.step}, "${i.latex}": ${i.reason}.` : `- ${i.reason}`))
    .join("\n");
}
