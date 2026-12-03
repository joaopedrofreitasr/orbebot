import { all, create } from "mathjs";
import { elementMeasure, type FigureSpec } from "@/components/whiteboard/figures";

const math = create(all, { predictable: true });

/**
 * Lê o número de um rótulo de figura ("6", "h = 4", "5 cm", "3√3", "≈ 8,49",
 * "60°", "2π"). Devolve null quando o rótulo não é só um número (ex.: "h", "x").
 * Só aceita dígitos, operações e √/π: nada de texto livre chega ao mathjs.
 */
export function labelValue(text: string): { value: number; approx: boolean } | null {
  let s = text.trim();
  const approx = /≈|~|\\approx/.test(s);
  // Fica só com o que vem depois do último "=" ou "≈" ("h = 4" -> "4").
  const parts = s.split(/=|≈|~|\\approx/);
  s = (parts[parts.length - 1] ?? "").trim();
  s = s
    .replace(
      /\s*(cm²|cm³|m²|m³|cm|mm|dm|km|m|u\.?c\.?|unidades?|graus?|°|\^\\circ|\\circ)\s*$/i,
      "",
    )
    .replace(/(\d),(\d)/g, "$1.$2")
    .replace(/·|×/g, "*");
  if (!/^[\d.\s+\-*/()√π]+$/.test(s) || !/\d|π/.test(s)) return null;
  s = s
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([\d.]+)/g, "sqrt($1)")
    .replace(/π/g, "pi")
    .replace(/([\d.)])\s*(sqrt|pi)/g, "$1*$2");
  try {
    const v: unknown = math.evaluate(s);
    return typeof v === "number" && Number.isFinite(v) ? { value: v, approx } : null;
  } catch {
    return null;
  }
}

/** Confere um rótulo com a medida do elemento. Devolve o problema, ou null. */
export function checkFigureLabel(spec: FigureSpec, element: string, text: string): string | null {
  const measure = elementMeasure(spec, element);
  if (measure === null) return null;
  const got = labelValue(text);
  if (!got) return null;
  // Arredondado ("≈" ou uma casa decimal) tem folga; valor exato, quase nenhuma.
  const tol = got.approx ? Math.max(0.051, 0.02 * measure) : Math.max(0.051, 0.005 * measure);
  if (Math.abs(got.value - measure) <= tol) return null;
  const right = Number(measure.toFixed(2));
  return `o rótulo "${text}" de ${element} não confere: com essas medidas, ${element} mede ${String(right).replace(".", ",")}.`;
}
