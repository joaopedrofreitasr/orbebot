/**
 * Parser de [[marcas]] no LaTeX de uma linha.
 * "2x + [[3]] = 11" -> [{text:"2x + "}, {text:"3", mark:"3"}, {text:" = 11"}]
 * A marca é a ÚNICA forma de apontar um termo (highlight/strike usam o texto marcado).
 */
export type Segment = { text: string; mark: string | null };

const MARK_RE = /\[\[(.+?)\]\]/g;

export function parseMarks(latex: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  for (const m of latex.matchAll(MARK_RE)) {
    const index = m.index ?? 0;
    if (index > last) segments.push({ text: latex.slice(last, index), mark: null });
    const inner = m[1] ?? "";
    segments.push({ text: inner, mark: normalizeTarget(inner) });
    last = index + m[0].length;
  }
  if (last < latex.length) segments.push({ text: latex.slice(last), mark: null });
  // Pedaços só de espaço não viram nada na lousa.
  return segments.filter((s) => s.text.trim().length > 0);
}

/** Textos marcados numa linha, na ordem. */
export function markTargets(latex: string): string[] {
  return parseMarks(latex)
    .map((s) => s.mark)
    .filter((m): m is string => m !== null);
}

/** Comparação de alvo: ignora espaços nas pontas. */
export function normalizeTarget(target: string): string {
  return target.trim();
}

/** Colchetes duplos que abrem e não fecham (ou vice-versa) indicam erro de digitação. */
export function hasUnbalancedMarks(latex: string): boolean {
  const withoutMarks = latex.replace(MARK_RE, "");
  return withoutMarks.includes("[[") || withoutMarks.includes("]]");
}
