import { FIGURE_ELEMENTS, FIGURE_FIELDS, FIGURE_KINDS } from "./figures";

/**
 * Como usar as figuras: vai no prompt da aula por texto e (cópia em
 * agent/src/board-contract.ts) no da call. O teste de sincronia compara.
 */
export function figureGuide(): string {
  const kinds = FIGURE_KINDS.map((k) => `  - ${k}: ${FIGURE_FIELDS[k].join(", ")}`).join("\n");
  const elements = FIGURE_KINDS.map((k) => `  - ${k}: ${FIGURE_ELEMENTS[k].join(", ")}`).join("\n");
  return `- {"type":"figure","kind":"...", medidas, "labels":{"elemento":"texto"}?}: desenha uma figura plana ou um sólido 3D (em perspectiva, com as arestas escondidas tracejadas). Você só dá o tipo, as medidas e os rótulos; a lousa calcula o desenho.
  Tipos e medidas obrigatórias (nenhuma outra):
${kinds}
  "n" é o número de lados da base (polygon: 3 a 12; prism e pyramid: 3 a 8). No triangle, a, b e c são os lados opostos aos vértices A, B e C (c fica na base). Planas: square, rectangle, circle, polygon, triangle, angle. Sólidos 3D: cube, box (paralelepípedo), prism, pyramid, cylinder, cone, sphere.
  Elementos (para "labels" e "reveal"):
${elements}
  Rótulos: texto curto e simples, sem LaTeX ("6", "h = 4", "5 cm", "3√3", "60°", "r", "O"). Rótulo com número é conferido com a geometria: precisa ser o valor certo.
- {"type":"reveal","element":"...","text":"..."?,"color":"amber"|"coral"|"mint"?}: destaca em cor um elemento da última figura (ex.: a altura ou o apótema na hora em que você fala dele), com rótulo opcional.`;
}
