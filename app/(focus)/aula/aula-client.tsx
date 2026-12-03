"use client";

import { PhoneCall, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import { lessonScriptSchema, type LessonScript } from "@/components/whiteboard/schema";
import { messages } from "@/lib/i18n/pt-BR";
import { CallLesson } from "./call-lesson";
import { LiveLesson, LessonHeader } from "./live-lesson";

const t = messages.lesson;

type Phase =
  | { name: "call" }
  | { name: "form" }
  | { name: "loading"; topic: string }
  | { name: "error"; topic: string; message: string }
  | { name: "off_topic"; message: string }
  | { name: "lesson"; script: LessonScript; cached: boolean; degraded: boolean; key: number };

// A resposta da API também é validada aqui: nunca renderizamos JSON não validado.
const lessonResponse = z.union([
  z.object({
    lesson: z.object({ id: z.string().nullable(), script: lessonScriptSchema }),
    cached: z.boolean(),
    degraded: z.boolean().optional(),
  }),
  z.object({ offTopic: z.literal(true), message: z.string() }),
  z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
]);

async function requestLesson(topic: string): Promise<Phase> {
  let body: unknown;
  try {
    const res = await fetch("/api/orbe/lesson", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ topic }),
    });
    body = await res.json();
  } catch {
    return { name: "error", topic, message: t.networkError };
  }
  const parsed = lessonResponse.safeParse(body);
  if (!parsed.success) return { name: "error", topic, message: messages.ai.errors.failed };
  const data = parsed.data;
  if ("error" in data) return { name: "error", topic, message: data.error.message };
  if ("offTopic" in data) return { name: "off_topic", message: data.message };
  return {
    name: "lesson",
    script: data.lesson.script,
    cached: data.cached,
    degraded: data.degraded ?? false,
    key: Date.now(),
  };
}

export function AulaClient({
  initialTopic,
  voiceLab,
}: {
  initialTopic: string | null;
  /** Mostra o laboratório de voz (só no link de teste). */
  voiceLab: boolean;
}) {
  const [phase, setPhase] = useState<Phase>(() =>
    // Padrão: aula por voz. Com ?tema= (ou "prefiro digitar"), a aula por texto.
    initialTopic ? { name: "loading", topic: initialTopic } : { name: "call" },
  );
  const started = useRef(false);

  // Aberta com ?tema=: já pede a aula (uma vez, mesmo no modo estrito do React).
  useEffect(() => {
    if (!initialTopic || started.current) return;
    started.current = true;
    void requestLesson(initialTopic).then(setPhase);
  }, [initialTopic]);

  function start(topic: string) {
    setPhase({ name: "loading", topic });
    void requestLesson(topic).then(setPhase);
  }

  if (phase.name === "call") {
    return <CallLesson voiceLab={voiceLab} onPreferText={() => setPhase({ name: "form" })} />;
  }

  if (phase.name === "lesson") {
    return (
      <LiveLesson
        key={phase.key}
        script={phase.script}
        notice={phase.degraded ? messages.ai.degraded : phase.cached ? t.cached : null}
        onEnd={() => setPhase({ name: "form" })}
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col px-4 py-5 sm:px-6">
      <LessonHeader />
      <main id="conteudo" className="flex flex-1 items-center justify-center py-8">
        {phase.name === "form" && (
          <div className="flex w-full flex-col items-center gap-6">
            <TopicForm onSubmit={start} />
            <Pill onClick={() => setPhase({ name: "call" })}>
              <PhoneCall className="size-4" aria-hidden="true" />
              {messages.call.preferCall}
            </Pill>
          </div>
        )}
        {phase.name === "loading" && <Loading topic={phase.topic} />}
        {phase.name === "error" && (
          <Message text={phase.message}>
            <PrimaryButton onClick={() => start(phase.topic)}>
              <RotateCcw className="size-4" aria-hidden="true" />
              {t.tryAgain}
            </PrimaryButton>
            <Pill onClick={() => setPhase({ name: "form" })}>{t.otherTopic}</Pill>
          </Message>
        )}
        {phase.name === "off_topic" && (
          <Message text={phase.message}>
            <PrimaryButton onClick={() => setPhase({ name: "form" })}>{t.otherTopic}</PrimaryButton>
          </Message>
        )}
      </main>
    </div>
  );
}

function TopicForm({ onSubmit }: { onSubmit: (topic: string) => void }) {
  const [topic, setTopic] = useState("");
  const valid = topic.trim().length >= 3;
  return (
    <form
      className="flex w-full max-w-[560px] flex-col items-center gap-5 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(topic.trim());
      }}
    >
      <Mascot size={150} priority />
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-semibold tracking-tight text-text">{t.formTitle}</h1>
        <p className="text-[15px] text-muted">{t.formHint}</p>
      </div>
      <div className="flex w-full flex-col gap-3 sm:flex-row">
        <label htmlFor="tema" className="sr-only">
          {t.topicLabel}
        </label>
        <input
          id="tema"
          name="tema"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          maxLength={200}
          autoComplete="off"
          placeholder={t.topicPlaceholder}
          className={inputClass}
        />
        <PrimaryButton type="submit" disabled={!valid} className="shrink-0">
          {t.start}
        </PrimaryButton>
      </div>
      <div
        role="group"
        aria-label={t.suggestionsLabel}
        className="flex flex-wrap justify-center gap-2"
      >
        {t.suggestions.map((s) => (
          <Pill key={s} onClick={() => onSubmit(s)}>
            {s}
          </Pill>
        ))}
      </div>
    </form>
  );
}

function Loading({ topic }: { topic: string }) {
  return (
    <div
      className="flex max-w-[480px] flex-col items-center gap-4 text-center"
      role="status"
      aria-live="polite"
    >
      <Mascot size={150} className="motion-safe:animate-pulse" />
      <p className="font-hand text-[30px] leading-tight font-bold text-text">{topic}</p>
      <p className="text-[17px] font-semibold text-text">{t.loadingTitle}</p>
      <p className="text-sm text-muted">{t.loadingHint}</p>
    </div>
  );
}

function Message({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="flex max-w-[480px] flex-col items-center gap-5 text-center">
      <Mascot size={120} />
      <p role="alert" className="text-[17px] leading-snug text-text">
        {text}
      </p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
