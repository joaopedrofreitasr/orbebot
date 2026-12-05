/**
 * Ajustes do pedido ao Claude na call. Sem dependências (o teste do app importa).
 *
 * Por que existem (causa do "Orbe mudo"):
 * 1. O Claude Haiku 5.5 "pensa" por padrão (adaptive thinking). Num pedido de
 *    conteúdo ("Pitágoras passo a passo"), o pensamento gastava todo o limite de
 *    tokens da resposta e não sobrava nada para falar: o Orbe ficava ~6 s
 *    "pensando" e voltava a ouvir, mudo e sem erro (visto nos registros do agente).
 *    Além disso, o plugin do LiveKit descarta o pensamento e a API recusa a volta
 *    da lousa sem ele. Na call, o pensamento fica desligado (e a resposta sai mais rápido).
 * 2. Depois de várias chamadas seguidas da lousa, o LiveKit pede a resposta final
 *    com toolChoice "none", e o plugin tira a lista de ferramentas do pedido. Com
 *    chamadas antigas da lousa no histórico, a API também recusa. Aqui as
 *    ferramentas continuam no pedido, com tool_choice "none".
 * 3. Uma chamada da lousa cortada no meio (JSON incompleto) quebrava todos os
 *    pedidos seguintes da aula. Ela vira "{}".
 */

/**
 * Campos extras de todo pedido da call: pensamento desligado.
 * Cada modelo desliga de um jeito (a API recusa o jeito errado com HTTP 400):
 * - Sonnet 5.5: "between_tools" ("disabled" dá erro 400);
 * - Haiku 5.5 e outros: "disabled".
 */
export function callRequestExtras(model: string): Record<string, unknown> {
  if (/^claude-sonnet-5-5/.test(model)) return { thinking: { type: "between_tools" } };
  return { thinking: { type: "disabled" } };
}

/**
 * tool_choice da Anthropic para a escolha pedida pelo LiveKit.
 * Uma chamada da lousa por vez (a ordem dos passos importa).
 */
export function callToolChoice(toolChoice: unknown): Record<string, unknown> {
  if (toolChoice === "none") return { type: "none" };
  return { type: "auto", disable_parallel_tool_use: true };
}

/** Argumentos de ferramenta que a API aceita de volta no histórico. */
export function safeToolArgs(args: string): string {
  try {
    const parsed: unknown = JSON.parse(args);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? args : "{}";
  } catch {
    return "{}";
  }
}
