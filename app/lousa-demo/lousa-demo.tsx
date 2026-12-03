"use client";

import { useState } from "react";
import { Pill } from "@/components/ui/pill";
import { LessonPlayer } from "@/components/whiteboard/lesson-player";
import { SAMPLE_LESSONS } from "@/components/whiteboard/sample-lessons";
import { parseLessonScriptJson, type LessonScript } from "@/components/whiteboard/schema";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";

const t = messages.whiteboard;

function pretty(script: LessonScript): string {
  return JSON.stringify(script, null, 2);
}

const FIRST = SAMPLE_LESSONS[0];
if (!FIRST) throw new Error("Sem aulas de exemplo.");

export function LousaDemo() {
  const [lessonId, setLessonId] = useState(FIRST.id);
  const [script, setScript] = useState<LessonScript>(FIRST.script);
  const [jsonText, setJsonText] = useState(() => pretty(FIRST.script));
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  // Cada roteiro aplicado remonta o player (volta ao passo 0).
  const [version, setVersion] = useState(0);

  const sample = SAMPLE_LESSONS.find((l) => l.id === lessonId) ?? FIRST;

  function pick(id: string) {
    const lesson = SAMPLE_LESSONS.find((l) => l.id === id);
    if (!lesson) return;
    setLessonId(id);
    setScript(lesson.script);
    setVersion((v) => v + 1);
    setJsonText(pretty(lesson.script));
    setErrors([]);
    setStatus("");
  }

  function apply() {
    const result = parseLessonScriptJson(jsonText);
    if (!result.ok) {
      setErrors(result.errors);
      setStatus("");
      return;
    }
    setErrors([]);
    setScript(result.script);
    setVersion((v) => v + 1);
    setStatus(t.jsonApplied);
  }

  function restore() {
    setJsonText(pretty(sample.script));
    setScript(sample.script);
    setVersion((v) => v + 1);
    setErrors([]);
    setStatus("");
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label={t.lessonPicker} className="flex flex-wrap gap-2">
        {SAMPLE_LESSONS.map((l) => (
          <Pill key={l.id} selected={l.id === lessonId} onClick={() => pick(l.id)}>
            {l.label}
          </Pill>
        ))}
      </div>

      <LessonPlayer key={version} script={script} />

      <section className="flex flex-col gap-3 rounded-card border border-border bg-panel px-5 py-5">
        <h2 className="text-[15px] font-semibold text-text">{t.json}</h2>
        <p className="text-[13px] text-muted">{t.jsonHint}</p>
        <label htmlFor="roteiro-json" className="sr-only">
          {t.jsonLabel}
        </label>
        <textarea
          id="roteiro-json"
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          spellCheck={false}
          aria-invalid={errors.length > 0}
          aria-describedby={errors.length > 0 ? "roteiro-erros" : undefined}
          className={cn(
            "min-h-[260px] w-full resize-y rounded-field border bg-board p-3 font-mono text-[13px] leading-relaxed text-text-soft",
            errors.length > 0 ? "border-danger" : "border-border",
          )}
        />
        {errors.length > 0 && (
          <div
            id="roteiro-erros"
            role="alert"
            className="rounded-field border border-danger/50 bg-danger/10 px-4 py-3 text-sm text-text"
          >
            <p className="font-semibold">{t.jsonErrorTitle}</p>
            <ul className="mt-1 list-disc pl-5">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={apply}
            className="inline-flex min-h-11 items-center rounded-pill bg-primary-bg px-[22px] text-sm font-semibold text-primary-fg transition-[filter] hover:brightness-90"
          >
            {t.applyJson}
          </button>
          <Pill onClick={restore}>{t.restoreJson}</Pill>
          <span role="status" className="text-sm text-success">
            {status}
          </span>
        </div>
      </section>
    </div>
  );
}
