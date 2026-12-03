"use client";

import {
  AudioLines,
  Check,
  Ellipsis,
  Eraser,
  Image as ImageIcon,
  Keyboard,
  Menu,
  Mic,
  MicOff,
  MousePointer2,
  Pencil,
  PhoneCall,
  Play,
  RotateCcw,
  ScreenShare,
  Send,
  VideoOff,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCallBoard } from "@/components/call/use-call-board";
import { type ScriptStatus, useCallScript } from "@/components/call/use-call-script";
import { type AgentState, useOrbeCall } from "@/components/call/use-orbe-call";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Board } from "@/components/whiteboard/board";
import { useReducedMotion } from "@/components/whiteboard/player-controls";
import type { LessonPlan } from "@/lib/call/board-contract";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";

const t = messages.call;

type CallBoard = ReturnType<typeof useCallBoard>;

/** Aula por voz com o Orbe: conversa + lousa que ele escreve enquanto explica. */
export function CallLesson({ onPreferText }: { onPreferText: () => void }) {
  const reducedMotion = useReducedMotion();
  const board = useCallBoard({ reducedMotion });
  const script = useCallScript({ playStep: board.playStep });
  const { reset: resetBoard } = board;
  const { reset: resetScript } = script;
  const onStart = useCallback(() => {
    resetBoard();
    resetScript();
  }, [resetBoard, resetScript]);
  const call = useOrbeCall({
    onBoardRequest: board.handleRequest,
    onLessonPrepare: script.prepare,
    onLessonStep: script.step,
    onStart,
  });
  return (
    <>
      {call.status.name === "live" ? (
        <LiveCall
          call={call}
          board={board}
          plan={script.plan ?? call.plan}
          scriptStatus={script.status}
          reducedMotion={reducedMotion}
        />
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
  const startCall = () => void call.start();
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
              <PrimaryButton onClick={startCall}>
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
                  onClick={startCall}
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
  plan,
  scriptStatus,
  reducedMotion,
}: {
  call: ReturnType<typeof useOrbeCall>;
  board: CallBoard;
  /** Plano da aula: do roteiro, ou o que o Orbe publicou. */
  plan: LessonPlan | null;
  scriptStatus: ScriptStatus;
  reducedMotion: boolean;
}) {
  const elapsed = useElapsedSeconds();
  const [chatOpen, setChatOpen] = useState(false);
  const speaking = call.agentState === "speaking";
  const lastOrbe = call.lines.findLast((l) => l.who === "orbe");

  return (
    // No desktop a aula cabe exatamente na tela (como no design); no celular, rola.
    <div className="flex min-h-dvh flex-col gap-[18px] px-4 py-5 sm:px-6 lg:h-dvh lg:min-h-[720px]">
      <LessonHeader elapsed={elapsed} onEnd={call.end} />

      <main
        id="conteudo"
        className="flex flex-1 flex-col gap-[18px] lg:min-h-0 lg:flex-row lg:items-stretch"
      >
        <h1 className="sr-only">{t.lobbyTitle}</h1>

        {/* Lousa: o centro da aula */}
        <section
          aria-label={messages.whiteboard.boardLabel}
          className="flex min-w-0 flex-1 flex-col gap-[18px] rounded-card-lg border border-border bg-board px-4 py-4 sm:px-7 sm:py-6 lg:order-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-pill border border-border-strong bg-panel px-5 py-2 text-sm text-text">
              {board.board.title?.text ?? messages.whiteboard.boardLabel}
            </span>
            <BoardTools />
          </div>
          <Board
            state={board.board}
            rate={1}
            fading={board.fading}
            reducedMotion={reducedMotion}
            className="min-h-[420px] flex-1 rounded-none border-0 bg-transparent shadow-none lg:min-h-0"
          />
          {/* Legenda: a última fala do Orbe */}
          <p
            aria-live="polite"
            className="flex items-start gap-3 rounded-[14px] border border-border bg-panel px-4 py-2.5 text-sm leading-snug text-text-soft"
          >
            <i
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                speaking ? "bg-success" : "bg-muted",
              )}
              aria-hidden="true"
            />
            <span>
              <b className="font-semibold text-text">{messages.lesson.orbeName}:</b>{" "}
              {scriptStatus.name === "preparing"
                ? t.preparing(scriptStatus.topic)
                : (lastOrbe?.text ?? t.boardEmpty)}
            </span>
          </p>
        </section>

        <aside className="flex flex-col gap-[18px] lg:order-1 lg:min-h-0 lg:w-[318px] lg:shrink-0">
          {/* Orbe */}
          <section
            aria-label={messages.lesson.orbeName}
            className="relative flex h-[230px] items-start justify-center overflow-hidden rounded-card-lg border border-border bg-gradient-to-b from-panel-2 to-panel pt-3.5 lg:h-[min(384px,42dvh)] lg:shrink-0"
          >
            <Mascot
              size={170}
              alt=""
              className={cn("lg:hidden", speaking && !reducedMotion && "animate-pulse")}
            />
            <Mascot
              size={260}
              alt=""
              priority
              className={cn("hidden lg:block", speaking && !reducedMotion && "animate-pulse")}
            />
            <div className="absolute inset-x-[18px] bottom-3.5 flex items-end justify-between gap-2">
              <div>
                <p className="text-2xl leading-tight font-semibold text-text">
                  {messages.lesson.orbeName}
                </p>
                <p className="text-[13px] text-muted">{messages.lesson.orbeRole}</p>
              </div>
              <StatePill state={call.agentState} />
            </div>
          </section>

          {/* Plano da aula (o Orbe publica os passos enquanto explica) */}
          <section className="flex flex-col gap-1.5 rounded-card-lg border border-border bg-panel px-[18px] pt-[18px] pb-3.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            <h2 className="flex items-center gap-3 px-1 pb-2 text-[15px] font-semibold text-text">
              <Menu className="size-5" aria-hidden="true" />
              {messages.lesson.plan}
            </h2>
            <CallPlan plan={plan} />
          </section>
        </aside>
      </main>

      {/* Controles da chamada (no celular, ficam sempre à mão) */}
      <div className="sticky bottom-3 z-10 flex justify-center lg:static">
        <div className="relative">
          {chatOpen && <ChatPanel call={call} onClose={() => setChatOpen(false)} />}
          <div
            role="toolbar"
            aria-label={t.controls}
            className="flex items-center gap-3 rounded-pill border border-border bg-panel px-4 py-2.5 sm:gap-3.5"
          >
            <button
              type="button"
              onClick={() => void call.toggleMic()}
              aria-pressed={call.micOn}
              aria-label={call.micOn ? t.micMute : t.micUnmute}
              title={call.micOn ? t.micMute : t.micUnmute}
              className={cn(
                "grid size-[60px] place-items-center rounded-full border transition-[background-color]",
                call.micOn
                  ? "border-transparent bg-text text-bg"
                  : "border-border bg-panel-3 text-text",
              )}
            >
              {call.micOn ? (
                <Mic className="size-6" aria-hidden="true" />
              ) : (
                <MicOff className="size-6" aria-hidden="true" />
              )}
            </button>
            <RoundButton
              label={t.repeat}
              onClick={() => void call.sendText(t.repeatText)}
              icon={<AudioLines className="size-6" aria-hidden="true" />}
            />
            <RoundButton
              label={`${t.camera} (${t.soon})`}
              disabled
              icon={<VideoOff className="size-6" aria-hidden="true" />}
            />
            <RoundButton
              label={`${t.screen} (${t.soon})`}
              disabled
              icon={<ScreenShare className="size-6" aria-hidden="true" />}
            />
            <RoundButton
              label={chatOpen ? t.closeMore : t.more}
              pressed={chatOpen}
              onClick={() => setChatOpen((v) => !v)}
              icon={<Ellipsis className="size-6" aria-hidden="true" />}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function RoundButton({
  label,
  icon,
  onClick,
  disabled,
  pressed,
}: {
  label: string;
  icon: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "grid size-12 place-items-center rounded-full border text-text transition-[border-color,background-color] sm:size-14",
        pressed ? "border-border-strong bg-panel-3" : "border-border bg-panel-2",
        disabled ? "cursor-not-allowed opacity-45" : "hover:border-border-strong",
      )}
    >
      {icon}
    </button>
  );
}

/** Ferramentas da lousa (como no design). Desenhar junto com o Orbe vem depois. */
function BoardTools() {
  const tools = t.tools;
  const soon = (name: string) => `${name} (${t.soon})`;
  const base = "grid h-11 w-12 place-items-center rounded-field border";
  return (
    <div role="toolbar" aria-label={tools.label} className="hidden flex-wrap gap-2 sm:flex">
      <button
        type="button"
        aria-label={tools.select}
        aria-pressed
        title={tools.select}
        className={cn(base, "border-border-strong bg-panel-3 text-text")}
      >
        <MousePointer2 className="size-[18px] fill-current" aria-hidden="true" />
      </button>
      {(
        [
          [tools.pencil, <Pencil key="p" className="size-[18px]" aria-hidden="true" />],
          [tools.eraser, <Eraser key="e" className="size-[18px]" aria-hidden="true" />],
          [
            tools.text,
            <span key="t" className="font-math text-xl leading-none" aria-hidden="true">
              T
            </span>,
          ],
          [
            tools.fn,
            <span key="f" className="font-math text-[17px] leading-none italic" aria-hidden="true">
              f(x)
            </span>,
          ],
          [tools.image, <ImageIcon key="i" className="size-[18px]" aria-hidden="true" />],
        ] as const
      ).map(([name, icon]) => (
        <button
          key={name}
          type="button"
          disabled
          aria-label={soon(name)}
          title={soon(name)}
          className={cn(
            base,
            "cursor-not-allowed border-border bg-panel text-text-soft opacity-60",
          )}
        >
          {icon}
        </button>
      ))}
    </div>
  );
}

/** Plano da aula: passos feitos (✓), o atual (▶) e os próximos (○). */
function CallPlan({ plan }: { plan: LessonPlan | null }) {
  if (!plan) return <p className="px-2.5 text-[14px] leading-snug text-muted">{t.planEmpty}</p>;
  return (
    <ol className="flex flex-col gap-1.5">
      {plan.steps.map((step, i) => {
        const current = i === plan.current;
        const done = i < plan.current;
        return (
          <li
            key={`${i}-${step}`}
            aria-current={current ? "step" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-field px-2.5 text-[14px]",
              current
                ? "bg-panel-3 font-semibold text-text"
                : done
                  ? "text-text-soft"
                  : "text-muted",
            )}
          >
            <span
              className={cn(
                "grid size-[22px] shrink-0 place-items-center rounded-full text-xs",
                done ? "bg-text text-bg" : current ? "text-text" : "border-2 border-border-strong",
              )}
            >
              {done ? (
                <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
              ) : current ? (
                <Play className="size-4 fill-current" aria-hidden="true" />
              ) : null}
            </span>
            {step}
          </li>
        );
      })}
    </ol>
  );
}

/** Conversa da aula e campo para escrever ao Orbe (abre pelo botão "…"). */
function ChatPanel({
  call,
  onClose,
}: {
  call: ReturnType<typeof useOrbeCall>;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const listRef = useRef<HTMLOListElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Acompanha a conversa: rola até a última fala.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [call.lines]);

  return (
    <section
      aria-label={t.transcriptTitle}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="absolute bottom-full left-1/2 mb-3 flex max-h-[min(60dvh,520px)] w-[min(440px,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-3 rounded-card-lg border border-border bg-panel p-[18px] shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="px-1 text-[15px] font-semibold text-text">{t.transcriptTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.closeMore}
          className="grid size-11 place-items-center rounded-full text-text-soft hover:text-text"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <ol
        ref={listRef}
        aria-live="polite"
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1"
      >
        {call.lines.length === 0 && (
          <li className="px-1 text-[14px] text-muted">{t.transcriptEmpty}</li>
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
          ref={inputRef}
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
