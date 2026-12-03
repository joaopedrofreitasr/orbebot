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
  "clear",
  "pause",
] as const;
