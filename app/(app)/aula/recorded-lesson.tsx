"use client";

import { FileText, Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { claimLessonPack, type LessonPack } from "@/lib/catalog/actions";
import { pickClosing, withClosing } from "@/lib/catalog/closings";
import type { CatalogLesson } from "@/lib/catalog/server";
import { messages } from "@/lib/i18n/pt-BR";
import { BrowserVoice } from "@/lib/voice/browser-voice";
import { RecordedVoice } from "@/lib/voice/recorded-voice";
import { LiveLesson } from "./live-lesson";

const t = messages.library;

/**
 * Aula pronta do catálogo: lousa + voz gravada do Orbe. No fim, o pacote
 * pós-aula (flashcards e questões prontos) vai para as telas do aluno.
 */
export function RecordedLesson({
  lesson,
  onRaiseHand,
  onEnd,
  autoStart = false,
  label = messages.lesson.recorded,
}: {
  lesson: CatalogLesson;
  /** "Levantar a mão" (aula ao vivo). Sem ele, o botão não aparece. */
  onRaiseHand?: () => void;
  onEnd: () => void;
  /** Começa a explicar sozinha (Aula com o Orbe). */
  autoStart?: boolean;
  label?: string;
}) {
  // O "Sua vez" anuncia o material preparado (frase sorteada, gravada com a voz do Orbe).
  const [script] = useState(() => withClosing(lesson.script, pickClosing()));
  const voice = useMemo(
    () => new RecordedVoice([...lesson.clips, ...lesson.closings], new BrowserVoice()),
    [lesson.clips, lesson.closings],
  );
  const [pack, setPack] = useState<LessonPack | "loading" | null>(null);

  const onFinished = useCallback(() => {
    setPack("loading");
    void claimLessonPack(lesson.slug)
      .catch((): LessonPack => ({ ok: false }))
      .then(setPack);
  }, [lesson.slug]);

  return (
    <LiveLesson
      script={script}
      notice={null}
      voice={voice}
      label={label}
      autoStart={autoStart}
      onRaiseHand={onRaiseHand}
      onEnd={onEnd}
      onFinished={onFinished}
      afterEnd={<PackPanel pack={pack} />}
    />
  );
}

export function PackPanel({ pack }: { pack: LessonPack | "loading" | null }) {
  if (!pack) return null;
  if (pack === "loading") {
    return (
      <p role="status" className="text-[13px] text-muted">
        {t.packPreparing}
      </p>
    );
  }
  if (!pack.ok) {
    return (
      <p role="alert" className="text-[13px] text-danger">
        {t.packError}
      </p>
    );
  }
  if (!pack.deckId && !pack.setId && !pack.materialId) return null;
  return (
    <section
      aria-label={t.packTitle}
      role="status"
      className="flex flex-col gap-3 rounded-field border border-border bg-panel-2 px-4 py-3.5"
    >
      <p className="text-sm font-semibold text-text">
        {t.packTitle}:{" "}
        {[
          pack.deckId && t.packCards(pack.cards),
          pack.setId && t.packQuestions(pack.questions),
          pack.materialId && t.packSummary,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      <div className="flex flex-wrap gap-2">
        {pack.deckId && (
          <Link
            href={`/flashcards?d=${pack.deckId}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-text px-4 text-sm font-semibold text-bg"
          >
            <Layers className="size-4" aria-hidden="true" />
            {t.packOpenCards}
          </Link>
        )}
        {pack.setId && (
          <Link
            href={`/questoes?s=${pack.setId}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong px-4 text-sm font-semibold text-text hover:border-text"
          >
            <ListChecks className="size-4" aria-hidden="true" />
            {t.packOpenQuestions}
          </Link>
        )}
        {pack.materialId && (
          <Link
            href={`/materiais?m=${pack.materialId}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong px-4 text-sm font-semibold text-text hover:border-text"
          >
            <FileText className="size-4" aria-hidden="true" />
            {t.packOpenSummary}
          </Link>
        )}
      </div>
    </section>
  );
}
