/**
 * Constantes da lousa que o app também conhece (sem dependências, para o teste
 * lib/ai/persona-sync.test.ts poder importar sem o pacote do LiveKit).
 * Cópias de lib/call/board-contract.ts e components/whiteboard/schema.ts.
 */
export const CALL_BOARD_RPC = "orbe.lousa";

export const ACTION_TYPES = [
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

/* Figuras: cópias de components/whiteboard/figures.ts e figure-guide.ts. */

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
type FigureField = (typeof FIGURE_FIELDS_ALL)[number];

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
