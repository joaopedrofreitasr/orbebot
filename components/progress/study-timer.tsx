"use client";

import { useEffect } from "react";
import { saveStudyTime } from "@/lib/progress/actions";
import type { StudyKind } from "@/lib/progress/study-kinds";

/** Sem mexer na tela por mais que isto, o tempo para de contar. */
const IDLE_MS: Record<StudyKind, number> = {
  // Na aula o aluno só assiste e escuta.
  lesson: 10 * 60_000,
  chat: 3 * 60_000,
  flashcards: 2 * 60_000,
  questions: 3 * 60_000,
  materials: 5 * 60_000,
};
const SAVE_EVERY_S = 30;

/**
 * Conta o tempo ativo de estudo na tela (aba visível e aluno mexendo) e grava
 * em `study_sessions` a cada 30 s e ao sair. Não desenha nada.
 */
export function StudyTimer({ kind }: { kind: StudyKind }) {
  useEffect(() => {
    let id: string | null = null;
    let seconds = 0;
    let saved = 0;
    let saving = false;
    let lastInput = performance.now();

    const touch = () => {
      lastInput = performance.now();
    };
    const save = () => {
      if (saving || seconds === saved || seconds < 5) return;
      saving = true;
      const total = seconds;
      saveStudyTime(id, kind, total)
        .then((r) => {
          if (r.id) {
            id = r.id;
            saved = total;
          }
        })
        .catch(() => {})
        .finally(() => {
          saving = false;
        });
    };
    const tick = setInterval(() => {
      const active =
        document.visibilityState === "visible" && performance.now() - lastInput < IDLE_MS[kind];
      if (!active) return;
      seconds++;
      if (seconds % SAVE_EVERY_S === 0) save();
    }, 1000);
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };

    const events = ["pointerdown", "keydown", "scroll", "wheel", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(tick);
      for (const e of events) window.removeEventListener(e, touch);
      document.removeEventListener("visibilitychange", onHide);
      save();
    };
  }, [kind]);
  return null;
}
