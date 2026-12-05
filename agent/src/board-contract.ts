/**
 * Constantes da lousa que o app também conhece (sem dependências, para o teste
 * lib/ai/persona-sync.test.ts poder importar sem o pacote do LiveKit).
 * Cópias de lib/call/board-contract.ts e components/whiteboard/schema.ts.
 */
export const CALL_BOARD_RPC = "orbe.lousa";

/** Aula com roteiro: preparar (o navegador busca o roteiro) e um passo por vez. */
export const CALL_LESSON_PREPARE_RPC = "orbe.aula.preparar";
export const CALL_LESSON_STEP_RPC = "orbe.aula.passo";

/** Atributo do plano da aula (passos e passo atual) e o máximo de passos. */
export const ATTR_LESSON_PLAN = "orbe.plano";
export const MAX_PLAN_STEPS = 6;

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

/* Cópia de components/whiteboard/layout-guide.ts. */
export function boardLayoutGuide(): string {
  return `## Como montar a lousa (como o quadro de um bom professor)
A lousa tem duas colunas: à esquerda a explicação, à direita o exemplo. A lousa decide o tamanho e a posição de tudo.
- {"type":"title","text":"..."}: tema escrito à mão no topo (até 40 caracteres). Comece cada assunto com "clear" e "title".
- {"type":"text","text":"..."}: uma frase curta de explicação (até 120 caracteres), com a matemática entre $...$. Ex.: "A área da base de um hexágono regular é $6$ vezes a de um triângulo equilátero."
- {"type":"example","text":"..."}: abre a coluna do exemplo, à direita, com o enunciado curto (matemática entre $...$). Tudo o que vier depois vai para essa coluna, até o próximo "clear".
Ordem de uma boa lousa:
1. "clear", "title".
2. Explicação: no máximo duas frases "text". Logo depois, a fórmula principal com "write" e "emphasis": true (ela aparece numa caixa de destaque). Complete com 1 a 4 linhas "write" curtas, só de fórmula (definições, casos, unidades); cada uma vira um item da lista.
3. Exemplo: "example" com o enunciado. Cada passo da resolução numa linha "write", só com matemática (ex.: "A_b = 6^2 = 36"). O resultado final em "write" com "emphasis": true.
4. Figuras e gráficos aparecem na coluna em que você está: desenhe junto da fórmula ou junto do exemplo.
Regras:
- A lousa tem muito mais fórmula do que texto. Nada de parágrafos. Em "write", nada de frases: no máximo um rótulo de 2 ou 3 palavras com \\text{...} (ex.: "\\text{Base: } A_b = 36").
- Uma lousa, um assunto. Se uma coluna passar de uns 8 itens ou o assunto mudar, use "clear" e recomece com "title".`;
}
