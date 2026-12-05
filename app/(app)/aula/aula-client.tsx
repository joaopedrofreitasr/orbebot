"use client";

import { PhoneCall, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import type { LessonScript } from "@/components/whiteboard/schema";
import { messages } from "@/lib/i18n/pt-BR";
import { CallLesson } from "./call-lesson";
import { LiveLesson, LessonHeader } from "./live-lesson";
import { fetchLessonScript } from "@/components/call/request-lesson";
import type { CatalogItem, CatalogLesson } from "@/lib/catalog/server";
import { Library } from "./library";
import { claimLessonPack, type LessonPack } from "@/lib/catalog/actions";
import { pickClosing, withClosing } from "@/lib/catalog/closings";
import { generateLessonPack } from "@/lib/catalog/generate-pack";
import { OrbeClass } from "./orbe-class";
import { useHideAppNav } from "@/components/ui/use-hide-app-nav";
import { PackPanel, RecordedLesson } from "./recorded-lesson";

const t = messages.lesson;

type Phase =
  | { name: "class" }
  | { name: "library" }
  | { name: "recorded"; lesson: CatalogLesson; fromClass?: boolean }
  | { name: "call" }
  | { name: "form" }
  | { name: "loading"; topic: string }
  | { name: "error"; topic: string; message: string }
  | { name: "off_topic"; message: string }
  | {
      name: "lesson";
      script: LessonScript;
      cached: boolean;
      degraded: boolean;
      catalogSlug: string | null;
      key: number;
    };

async function requestLesson(topic: string): Promise<Phase> {
  const r = await fetchLessonScript(topic);
  if (r.kind === "error") return { name: "error", topic, message: r.message };
  if (r.kind === "off_topic") return { name: "off_topic", message: r.message };
  return {
    name: "lesson",
    script: r.script,
    cached: r.cached,
    degraded: r.degraded,
    catalogSlug: r.catalogSlug,
    key: Date.now(),
  };
}

export function AulaClient({
  initialTopic,
  catalog,
  recorded,
  lineClips,
}: {
  initialTopic: string | null;
  catalog: CatalogItem[];
  recorded: CatalogLesson | null;
  /** Falas fixas gravadas do Orbe (entrada, tema encontrado, sugestões). */
  lineClips: { text: string; url: string }[];
}) {
  const [phase, setPhase] = useState<Phase>(() =>
    // Aula pronta pedida (?aula=) > tema digitado (?tema=) > Aula com o Orbe.
    recorded
      ? { name: "recorded", lesson: recorded }
      : initialTopic
        ? { name: "loading", topic: initialTopic }
        : { name: "class" },
  );
  // A aula ao vivo por voz (LiveKit) saiu da tela (decisão de 2026-12-05);
  // o código continua em call-lesson.tsx para religar no futuro.
  const home: Phase = { name: "class" };
  const started = useRef(false);
  // Dentro da Aula com o Orbe (depois de "Entrar na aula"), o menu do app some.
  // Fica aqui, e não na tela, para não piscar ao passar do pedido para a aula.
  const [joined, setJoined] = useState(false);
  useHideAppNav(
    (phase.name === "class" && joined) || (phase.name === "recorded" && !!phase.fromClass),
  );

  // Aberta com ?tema=: já pede a aula (uma vez, mesmo no modo estrito do React).
  useEffect(() => {
    if (!initialTopic || recorded || started.current) return;
    started.current = true;
    void requestLesson(initialTopic).then(setPhase);
  }, [initialTopic, recorded]);

  function start(topic: string) {
    setPhase({ name: "loading", topic });
    void requestLesson(topic).then(setPhase);
  }

  if (phase.name === "class") {
    return (
      <OrbeClass
        lineClips={lineClips}
        onJoin={() => setJoined(true)}
        onLesson={(lesson) => setPhase({ name: "recorded", lesson, fromClass: true })}
        onLibrary={
          catalog.length > 0
            ? () => {
                setJoined(false);
                setPhase({ name: "library" });
              }
            : undefined
        }
      />
    );
  }

  if (phase.name === "library") {
    return <Library catalog={catalog} onBack={() => setPhase(home)} />;
  }

  if (phase.name === "recorded") {
    return (
      <RecordedLesson
        key={phase.lesson.slug}
        lesson={phase.lesson}
        onEnd={() => {
          setJoined(false);
          setPhase(home);
        }}
        autoStart={phase.fromClass ?? false}
        label={messages.orbeClass.title}
      />
    );
  }

  if (phase.name === "call") {
    return (
      <CallLesson
        onPreferText={() => setPhase({ name: "form" })}
        onLibrary={catalog.length > 0 ? () => setPhase({ name: "library" }) : undefined}
      />
    );
  }

  if (phase.name === "lesson") {
    return <TextLesson key={phase.key} phase={phase} onEnd={() => setPhase(home)} />;
  }

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
      <LessonHeader />
      <div className="flex flex-1 items-center justify-center py-8">
        {phase.name === "form" && (
          <div className="flex w-full flex-col items-center gap-6">
            <TopicForm onSubmit={start} />
            {catalog.length > 0 && (
              <Pill onClick={() => setPhase({ name: "library" })}>{messages.library.back}</Pill>
            )}
            <Pill onClick={() => setPhase(home)}>
              <PhoneCall className="size-4" aria-hidden="true" />
              {messages.orbeClass.title}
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
      </div>
    </div>
  );
}

/**
 * Aula pedida por texto. O "Sua vez" anuncia o material: aula pronta copia o
 * do catálogo no fim; aula gerada na hora gera flashcards, questões e resumo
 * durante a aula.
 */
function TextLesson({
  phase,
  onEnd,
}: {
  phase: Extract<Phase, { name: "lesson" }>;
  onEnd: () => void;
}) {
  const [script] = useState(() => withClosing(phase.script, pickClosing()));
  const [pack, setPack] = useState<LessonPack | "loading" | null>(null);
  const generating = useRef<Promise<LessonPack> | null>(null);

  useEffect(() => {
    if (phase.catalogSlug || generating.current) return;
    generating.current = generateLessonPack(script.title).catch((): LessonPack => ({ ok: false }));
  }, [phase.catalogSlug, script.title]);

  const onFinished = useCallback(() => {
    const pending = phase.catalogSlug
      ? claimLessonPack(phase.catalogSlug).catch((): LessonPack => ({ ok: false }))
      : generating.current;
    if (!pending) return;
    setPack("loading");
    void pending.then(setPack);
  }, [phase.catalogSlug]);

  return (
    <LiveLesson
      script={script}
      notice={phase.degraded ? messages.ai.degraded : phase.cached ? t.cached : null}
      onEnd={onEnd}
      onFinished={onFinished}
      afterEnd={<PackPanel pack={pack} />}
    />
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
