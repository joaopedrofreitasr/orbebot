"use client";

import {
  AudioLines,
  Check,
  Ellipsis,
  Keyboard,
  LibraryBig,
  Maximize2,
  Menu,
  Mic,
  MicOff,
  Minimize2,
  PhoneCall,
  PhoneOff,
  Play,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useCallBoard } from "@/components/call/use-call-board";
import { useCallScript } from "@/components/call/use-call-script";
import { type AgentState, useOrbeCall } from "@/components/call/use-orbe-call";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { Board } from "@/components/whiteboard/board";
import { useReducedMotion } from "@/components/whiteboard/player-controls";
import type { LessonPlan } from "@/lib/call/board-contract";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";
import { PackPanel } from "./recorded-lesson";

const t = messages.call;

type OrbeCall = ReturnType<typeof useOrbeCall>;

/**
 * Aula ao vivo: a lousa já está no lugar e o aluno entra pelo botão verde.
 * Na call, o aluno diz o tema; se for um dos temas prontos, o Orbe usa a aula
 * do catálogo (sem gerar nada), senão prepara uma na hora.
 */
export function CallLesson({
  onPreferText,
  onLibrary,
}: {
  onPreferText: () => void;
  onLibrary?: () => void;
}) {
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
  const { status } = call;
  const live = status.name === "live";
  const plan = live ? (script.plan ?? call.plan) : null;
  const [chatOpen, setChatOpen] = useState(false);
  const speaking = live && call.agentState === "speaking";
  const lastOrbe = call.lines.findLast((l) => l.who === "orbe");
  const boardRef = useRef<HTMLElement>(null);
  const fullscreen = useFullscreen(boardRef);

  // Na call, o menu do app sai de cena (o layout lê este atributo) e volta ao sair.
  useEffect(() => {
    if (!live) return;
    document.documentElement.dataset.call = "live";
    return () => {
      delete document.documentElement.dataset.call;
    };
  }, [live]);

  const caption = live
    ? script.status.name === "preparing"
      ? t.preparing(script.status.topic)
      : (lastOrbe?.text ?? t.saySubject)
    : status.name === "connecting"
      ? t.states.connecting
      : status.name === "error"
        ? status.message
        : status.name === "ended"
          ? t.endedHint
          : t.idleCaption;

  return (
    // No computador a aula cabe na tela (como no design); no celular, rola.
    <div className="flex flex-col gap-[18px] lg:h-[calc(100dvh-3.5rem)] lg:min-h-[640px] land:h-[calc(100dvh-1rem)] land:gap-2">
      {live ? (
        <LiveHeader />
      ) : (
        <header className="flex flex-wrap items-center justify-between gap-3 land:flex-nowrap land:gap-2">
          <h1 className="text-[28px] font-semibold tracking-[-0.01em] land:text-lg">
            {t.lobbyTitle}
          </h1>
          <div className="flex flex-wrap gap-2">
            {onLibrary && (
              <Pill onClick={onLibrary}>
                <LibraryBig className="size-4" aria-hidden="true" />
                {t.library}
              </Pill>
            )}
            <Pill onClick={onPreferText}>
              <Keyboard className="size-4" aria-hidden="true" />
              {t.preferText}
            </Pill>
          </div>
        </header>
      )}

      <div className="flex flex-1 flex-col gap-[18px] lg:min-h-0 lg:flex-row lg:items-stretch land:min-h-0 land:flex-row land:items-stretch land:gap-2">
        {live && <h1 className="sr-only">{t.lobbyTitle}</h1>}

        {/* Lousa: o centro da aula */}
        <section
          ref={boardRef}
          aria-label={messages.whiteboard.boardLabel}
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-[18px] rounded-card-lg border bg-board px-4 py-4 transition-[border-color,box-shadow] duration-500 sm:px-7 sm:py-6 lg:order-2 land:order-2 land:gap-2 land:px-3 land:py-2 [&:fullscreen]:rounded-none [&:fullscreen]:border-0 [&:fullscreen]:p-8",
            live ? "border-border-strong shadow-[0_0_0_6px_#ffffff0a]" : "border-border",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-pill border border-border-strong bg-panel px-5 py-2 text-sm text-text">
              {board.board.title?.text ?? messages.whiteboard.boardLabel}
            </span>
            {fullscreen.supported && (
              <button
                type="button"
                onClick={fullscreen.toggle}
                aria-pressed={fullscreen.active}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-panel px-4 text-sm text-text transition-[border-color] hover:border-border-strong"
              >
                {fullscreen.active ? (
                  <Minimize2 className="size-4" aria-hidden="true" />
                ) : (
                  <Maximize2 className="size-4" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">
                  {fullscreen.active ? t.exitFullscreen : t.fullscreen}
                </span>
                <span className="sr-only sm:hidden">
                  {fullscreen.active ? t.exitFullscreen : t.fullscreen}
                </span>
              </button>
            )}
          </div>
          <Board
            state={board.board}
            rate={1}
            fading={board.fading}
            reducedMotion={reducedMotion}
            className="min-h-[360px] flex-1 rounded-none border-0 bg-transparent shadow-none lg:min-h-0 land:min-h-0"
          />
          {/* Legenda: a última fala do Orbe (ou o que fazer para começar) */}
          <p
            aria-live="polite"
            role={status.name === "error" ? "alert" : undefined}
            className="flex items-start gap-3 rounded-[14px] border border-border bg-panel px-4 py-2.5 text-sm leading-snug text-text-soft land:px-3 land:py-1.5 land:text-xs"
          >
            <i
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                speaking ? "bg-success" : "bg-muted",
              )}
              aria-hidden="true"
            />
            <span>
              <b className="font-semibold text-text">{messages.lesson.orbeName}:</b> {caption}
            </span>
          </p>
          {/* Material da aula pronta (copiado no "Sua vez") */}
          <PackPanel pack={script.pack} />
        </section>

        <aside className="flex flex-col gap-[18px] lg:order-1 lg:min-h-0 lg:w-[300px] lg:shrink-0 land:order-1 land:min-h-0 land:w-[176px] land:shrink-0 land:gap-2">
          {/* Orbe */}
          <section
            aria-label={messages.lesson.orbeName}
            className="relative flex h-[220px] items-start justify-center overflow-hidden rounded-card-lg border border-border bg-gradient-to-b from-panel-2 to-panel pt-3.5 lg:h-[min(340px,40dvh)] lg:shrink-0 land:h-[136px] land:shrink-0 land:pt-1.5"
          >
            <Mascot
              size={160}
              alt=""
              priority
              className={cn(
                "land:size-[84px]!",
                speaking && !reducedMotion && "animate-pulse",
                status.name === "connecting" && "motion-safe:animate-pulse",
              )}
            />
            <div className="absolute inset-x-[18px] bottom-3.5 flex items-end justify-between gap-2 land:inset-x-2.5 land:bottom-2">
              <div>
                <p className="text-2xl leading-tight font-semibold text-text land:text-base">
                  {messages.lesson.orbeName}
                </p>
                <p className="text-[13px] text-muted land:hidden">{messages.lesson.orbeRole}</p>
              </div>
              {live && <StatePill state={call.agentState} />}
            </div>
          </section>

          {/* Plano da aula (aparece quando o Orbe começa a explicar) */}
          <section className="flex flex-col gap-1.5 rounded-card-lg border border-border bg-panel px-[18px] pt-[18px] pb-3.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto land:min-h-0 land:flex-1 land:overflow-y-auto land:px-2.5 land:pt-2.5 land:pb-2">
            <h2 className="flex items-center gap-3 px-1 pb-2 text-[15px] font-semibold text-text">
              <Menu className="size-5" aria-hidden="true" />
              {messages.lesson.plan}
            </h2>
            <CallPlan plan={plan} />
          </section>
        </aside>
      </div>

      {/* Barra de baixo: botão verde para entrar; na call, os controles. */}
      {live ? (
        <div className="sticky bottom-3 z-10 flex justify-center motion-safe:animate-[fade-up_400ms_ease-out] lg:static land:static">
          <div className="relative">
            {chatOpen && <ChatPanel call={call} onClose={() => setChatOpen(false)} />}
            <CallControls
              call={call}
              chatOpen={chatOpen}
              onToggleChat={() => setChatOpen((v) => !v)}
            />
          </div>
        </div>
      ) : (
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 md:bottom-3 lg:static land:static">
          <p className="hidden text-[13px] text-muted sm:block land:hidden">{t.micNote}</p>
          {(status.name !== "error" || status.canRetry) && (
            <button
              type="button"
              onClick={() => void call.start()}
              disabled={status.name === "connecting"}
              className="inline-flex min-h-14 items-center gap-2.5 rounded-pill bg-success px-7 text-base font-semibold text-[#0a0a0a] shadow-lg transition-[filter] hover:brightness-110 disabled:opacity-70 land:min-h-11 land:px-5 land:text-sm"
            >
              {status.name === "error" ? (
                <RotateCcw className="size-5" aria-hidden="true" />
              ) : (
                <PhoneCall className="size-5" aria-hidden="true" />
              )}
              {status.name === "connecting"
                ? t.joining
                : status.name === "error"
                  ? t.tryAgain
                  : status.name === "ended"
                    ? t.again
                    : t.join}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function LiveHeader() {
  const elapsed = useElapsedSeconds();
  return <LessonHeader elapsed={elapsed} />;
}

/** Tela cheia de um elemento (a lousa). Esc sai, como sempre no navegador. */
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

function useFullscreen(ref: React.RefObject<HTMLElement | null>) {
  const supported = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenEnabled,
    () => false,
  );
  const active = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement !== null && document.fullscreenElement === ref.current,
    () => false,
  );
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void ref.current?.requestFullscreen().catch(() => undefined);
  };
  return { active, supported, toggle };
}

/** Microfone, "repetir" e conversa por texto. */
function CallControls({
  call,
  chatOpen,
  onToggleChat,
}: {
  call: OrbeCall;
  chatOpen: boolean;
  onToggleChat: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label={t.controls}
      className="flex items-center gap-3 rounded-pill border border-border bg-panel px-4 py-2.5 sm:gap-3.5 land:py-1.5"
    >
      <button
        type="button"
        onClick={() => void call.toggleMic()}
        aria-pressed={call.micOn}
        aria-label={call.micOn ? t.micMute : t.micUnmute}
        title={call.micOn ? t.micMute : t.micUnmute}
        className={cn(
          "grid size-[60px] place-items-center rounded-full border transition-[background-color]",
          call.micOn ? "border-transparent bg-text text-bg" : "border-border bg-panel-3 text-text",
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
        label={chatOpen ? t.closeMore : t.more}
        pressed={chatOpen}
        onClick={onToggleChat}
        icon={<Ellipsis className="size-6" aria-hidden="true" />}
      />
      <button
        type="button"
        onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
          call.end();
        }}
        className="inline-flex min-h-12 items-center gap-2 rounded-pill bg-[#dc2626] px-5 text-sm font-semibold text-white transition-[filter] hover:brightness-110 sm:min-h-14"
      >
        <PhoneOff className="size-5" aria-hidden="true" />
        {t.leave}
      </button>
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
function ChatPanel({ call, onClose }: { call: OrbeCall; onClose: () => void }) {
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
