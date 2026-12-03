/**
 * Como o Orbe monta a lousa, no layout do design (Aula.dc.html): título à mão,
 * explicação à esquerda, exemplo à direita. Vai no system prompt da aula por
 * texto e da call. O agente guarda uma cópia (agent/src/board-contract.ts),
 * conferida por lib/ai/persona-sync.test.ts.
 */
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
