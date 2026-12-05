// Versões dos documentos aceitos no cadastro. Ao mudar o texto de /termos ou
// /privacidade, suba a versão: o aluno precisará aceitar de novo.
export const CONSENT_VERSION = "2026-12-03";
export const REQUIRED_CONSENTS = ["terms", "privacy"] as const;
export type ConsentKind = (typeof REQUIRED_CONSENTS)[number];

/** true se o aluno já aceitou todos os documentos na versão atual. */
export function hasCurrentConsents(
  rows: ReadonlyArray<{ kind: string; version: string }>,
): boolean {
  return REQUIRED_CONSENTS.every((kind) =>
    rows.some((r) => r.kind === kind && r.version === CONSENT_VERSION),
  );
}
