"use client";

import { Keyboard, Mic, MicOff, PhoneCall, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type AgentState, useOrbeCall } from "@/components/call/use-orbe-call";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import { useReducedMotion } from "@/components/whiteboard/player-controls";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";

const t = messages.call;

/** Aula por voz com o Orbe (etapa 1: conversa; a lousa entra na etapa 2). */
export function CallLesson({ onPreferText }: { onPreferText: () => void }) {
  const call = useOrbeCall();
  return (
    <>
      {call.status.name === "live" ? (
        <LiveCall call={call} />
      ) : (
        <Lobby call={call} onPreferText={onPreferText} />
      )}
    </>
  );
}

function Lobby({
  call,
  onPreferText,
}: {
  call: ReturnType<typeof useOrbeCall>;
  onPreferText: () => void;
}) {
  const { status } = call;
  return (
    <div className="flex min-h-dvh flex-col px-4 py-5 sm:px-6">
      <LessonHeader />
      <main id="conteudo" className="flex flex-1 items-center justify-center py-8">
        <div className="flex w-full max-w-[520px] flex-col items-center gap-5 text-center">
          <Mascot
            size={150}
            priority
            className={cn(status.name === "connecting" && "motion-safe:animate-pulse")}
          />

          {status.name === "ended" ? (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-[28px] font-semibold tracking-tight text-text">
                  {t.endedTitle}
                </h1>
                <p className="text-[15px] text-muted">{t.endedHint}</p>
              </div>
              <PrimaryButton onClick={() => void call.start()}>
                <PhoneCall className="size-4" aria-hidden="true" />
                {t.again}
              </PrimaryButton>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-[28px] font-semibold tracking-tight text-text">
                  {t.lobbyTitle}
                </h1>
                <p className="text-[15px] text-muted">{t.lobbyHint}</p>
              </div>

              {status.name === "error" && (
                <p role="alert" className="text-[15px] leading-snug text-text">
                  {status.message}
                </p>
              )}

              {(status.name !== "error" || status.canRetry) && (
                <PrimaryButton
                  onClick={() => void call.start()}
                  disabled={status.name === "connecting"}
                  className="min-w-48"
                >
                  {status.name === "error" ? (
                    <RotateCcw className="size-4" aria-hidden="true" />
                  ) : (
                    <PhoneCall className="size-4" aria-hidden="true" />
                  )}
                  {status.name === "connecting"
                    ? t.joining
                    : status.name === "error"
                      ? t.tryAgain
                      : t.join}
                </PrimaryButton>
              )}
              <p className="text-[13px] text-muted" role="status" aria-live="polite">
                {status.name === "connecting" ? t.states.connecting : t.micNote}
              </p>
            </>
          )}

          <Pill onClick={onPreferText}>
            <Keyboard className="size-4" aria-hidden="true" />
            {t.preferText}
          </Pill>
        </div>
      </main>
    </div>
  );
}

function LiveCall({ call }: { call: ReturnType<typeof useOrbeCall> }) {
  const reducedMotion = useReducedMotion();
  const elapsed = useElapsedSeconds();
  const [text, setText] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const speaking = call.agentState === "speaking";

  // Acompanha a conversa: rola até a última fala.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [call.lines]);

  return (
    <div className="flex min-h-dvh flex-col gap-5 px-4 py-5 sm:px-6">
      <LessonHeader elapsed={elapsed} onEnd={call.end} />

      <main id="conteudo" className="grid flex-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Orbe */}
        <section
          aria-label={t.lobbyTitle}
          className="flex flex-col items-center justify-center gap-4 rounded-card border border-border bg-panel px-5 py-8"
        >
          <div
            className={cn(
              "grid place-items-center rounded-full p-3 transition-[box-shadow]",
              speaking && !reducedMotion && "shadow-[0_0_0_6px_var(--color-border-strong)]",
            )}
          >
            <Mascot
              size={180}
              alt=""
              className={cn(speaking && !reducedMotion && "animate-pulse")}
            />
          </div>
          <div className="text-center">
            <p className="text-xl font-semibold text-text">{messages.lesson.orbeName}</p>
            <p className="text-[13px] text-muted">{messages.lesson.orbeRole}</p>
          </div>
          <StatePill state={call.agentState} />
        </section>

        {/* Conversa (a lousa entra aqui na próxima etapa) */}
        <section className="flex min-h-[320px] min-w-0 flex-col gap-3 rounded-card-lg border border-border bg-panel p-4 sm:p-6">
          <h1 className="text-sm font-semibold text-text">{t.transcriptTitle}</h1>
          <ol
            ref={listRef}
            aria-live="polite"
            className="flex max-h-[55vh] flex-1 flex-col gap-3 overflow-y-auto pr-1"
          >
            {call.lines.length === 0 && (
              <li className="text-[15px] text-muted">{t.transcriptEmpty}</li>
            )}
            {call.lines.map((line) => (
              <li
                key={line.id}
                className={cn(
                  "max-w-[85%] rounded-field px-4 py-2.5 text-[15px] leading-snug",
                  line.who === "orbe"
                    ? "self-start border border-border bg-panel-2 text-text"
                    : "self-end bg-panel-3 text-text",
                  !line.final && "opacity-70",
                )}
              >
                <span className="mb-0.5 block text-xs font-semibold text-muted">
                  {line.who === "orbe" ? messages.lesson.orbeName : t.you}
                </span>
                {line.text}
              </li>
            ))}
          </ol>

          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              void call.sendText(text);
              setText("");
            }}
          >
            <label htmlFor="mensagem" className="sr-only">
              {t.typeLabel}
            </label>
            <input
              id="mensagem"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              autoComplete="off"
              placeholder={t.typePlaceholder}
              className={inputClass}
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden="true" />
              {t.send}
            </button>
          </form>
        </section>
      </main>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Pill
          selected={call.micOn}
          onClick={() => void call.toggleMic()}
          aria-label={call.micOn ? t.micMute : t.micUnmute}
          className="px-5"
        >
          {call.micOn ? (
            <Mic className="size-4" aria-hidden="true" />
          ) : (
            <MicOff className="size-4" aria-hidden="true" />
          )}
          {call.micOn ? t.micOn : t.micOff}
        </Pill>
      </div>
    </div>
  );
}

function StatePill({ state }: { state: AgentState }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-pill border border-border bg-panel-2 px-3.5 py-1.5 text-sm text-text"
    >
      <i
        className={cn(
          "size-2 rounded-full",
          state === "connecting" ? "bg-muted" : state === "thinking" ? "bg-warning" : "bg-success",
        )}
        aria-hidden="true"
      />
      {t.states[state]}
    </p>
  );
}

function useElapsedSeconds(): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return elapsed;
}
