/** Tipos de sessão de estudo (iguais ao check de `study_sessions.kind`). */
export const STUDY_KINDS = ["lesson", "chat", "flashcards", "questions", "materials"] as const;
export type StudyKind = (typeof STUDY_KINDS)[number];
