"use client";

import { Keyboard, Mic, MicOff, PhoneCall, RotateCcw, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useCallBoard } from "@/components/call/use-call-board";
import { type AgentState, useOrbeCall } from "@/components/call/use-orbe-call";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Board } from "@/components/whiteboard/board";
import { useReducedMotion } from "@/components/whiteboard/player-controls";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";

const t = messages.call;

type CallBoard = ReturnType<typeof useCallBoard>;

/** Aula por voz com o Orbe: conversa + lousa que ele escreve enquanto explica. */
export function CallLesson({ onPreferText }: { onPreferText: () => void }) {
  const reducedMotion = useReducedMotion();
  const board = useCallBoard({ reducedMotion });
  const call = useOrbeCall({ onBoardRequest: board.handleRequest, onStart: board.reset });
  return (
    <>
      {call.status.name === "live" ? (
        <LiveCall call={call} board={board} reducedMotion={reducedMotion} />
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

function LiveCall({
  call,
  board,
  reducedMotion,
}: {
  call: ReturnType<typeof useOrbeCall>;
  board: CallBoard;
  reducedMotion: boolean;
}) {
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

      <main id="conteudo" className="grid flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <h1 className="sr-only">{t.lobbyTitle}</h1>
        {/* Lousa: o Orbe escreve aqui enquanto explica */}
        <section className="flex min-w-0 flex-col gap-3">
          <Board
            state={board.board}
            rate={1}
            fading={board.fading}
            reducedMotion={reducedMotion}
            className="h-[clamp(300px,52vh,560px)]"
          />
          {board.board.items.length === 0 && (
            <p className="text-center text-[13px] text-muted">{t.boardEmpty}</p>
          )}
        </section>

        <aside className="flex min-w-0 flex-col gap-4">
          {/* Orbe */}
          <section
            aria-label={messages.lesson.orbeName}
            className="flex items-center gap-4 rounded-card border border-border bg-panel px-4 py-4"
          >
            <div
              className={cn(
                "grid shrink-0 place-items-center rounded-full p-1.5 transition-[box-shadow]",
                speaking && !reducedMotion && "shadow-[0_0_0_5px_var(--color-border-strong)]",
              )}
            >
              <Mascot
                size={72}
                alt=""
                className={cn(speaking && !reducedMotion && "animate-pulse")}
              />
            </div>
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <p className="text-lg font-semibold text-text">{messages.lesson.orbeName}</p>
              <StatePill state={call.agentState} />
            </div>
          </section>

          {/* Conversa */}
          <section className="flex min-h-[260px] flex-1 flex-col gap-3 rounded-card border border-border bg-panel p-4">
            <h2 className="text-sm font-semibold text-text">{t.transcriptTitle}</h2>
            <ol
              ref={listRef}
              aria-live="polite"
              className="flex max-h-[40vh] flex-1 flex-col gap-2.5 overflow-y-auto pr-1"
            >
              {call.lines.length === 0 && (
                <li className="text-[14px] text-muted">{t.transcriptEmpty}</li>
              )}
              {call.lines.map((line) => (
                <li
                  key={line.id}
                  className={cn(
                    "max-w-[92%] rounded-field px-3.5 py-2 text-[14px] leading-snug",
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
              className="flex gap-2"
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
                aria-label={t.send}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-pill bg-primary-bg px-3.5 text-primary-fg disabled:opacity-50"
              >
                <Send className="size-4" aria-hidden="true" />
              </button>
            </form>
          </section>
        </aside>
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
