/**
 * Marca de erro no fim do texto do chat em streaming (o status HTTP já foi
 * enviado quando a resposta começou). Depois dela vem a mensagem amigável.
 */
export const CHAT_ERROR_MARK = "\u0000ERRO:";

/** Separa o texto da resposta e a mensagem de erro (se houver). */
export function splitChatStream(raw: string): { text: string; error: string | null } {
  const i = raw.indexOf(CHAT_ERROR_MARK);
  if (i < 0) return { text: raw, error: null };
  return { text: raw.slice(0, i), error: raw.slice(i + CHAT_ERROR_MARK.length) || null };
}
