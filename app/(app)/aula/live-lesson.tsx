"use client";

import {
  AudioLines,
  Clock,
  Hand,
  Maximize2,
  MessageCircleQuestion,
  Minimize2,
  Send,
  Square,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { useFullscreen } from "@/components/ui/use-fullscreen";
import { Board } from "@/components/whiteboard/board";
import { StepProgress } from "@/components/whiteboard/lesson-player";
import {
  PlanList,
  PlayerControls,
  useLessonControls,
} from "@/components/whiteboard/player-controls";
import type { LessonScript } from "@/components/whiteboard/schema";
import { messages } from "@/lib/i18n/pt-BR";
import type { VoiceProvider } from "@/lib/voice/voice-provider";
import { cn } from "@/lib/utils";

const t = messages.lesson;

/** Barra superior: "Aula ao vivo · Matemática", cronômetro e Encerrar. */
export function LessonHeader({
  elapsed,
  onEnd,
  label = t.live,
}: {
  elapsed?: number;
  onEnd?: () => void;
  label?: string;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <p className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-panel px-5 text-sm">
        <AudioLines className="size-4" aria-hidden="true" />
        <span className="font-medium text-text">{label}</span>
        <span className="text-muted" aria-hidden="true">
          ·
        </span>
        <span className="text-text-soft">{t.subject}</span>
      </p>
      <div className="flex items-center gap-2">
        {elapsed !== undefined && (
          <span className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-panel px-4 text-sm text-text tabular-nums">
            <Clock className="size-4" aria-hidden="true" />
            <span className="sr-only">{t.timer}: </span>
            {formatElapsed(elapsed)}
          </span>
        )}
        {onEnd && (
          <button
            type="button"
            onClick={onEnd}
            className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-panel px-4 text-sm font-medium text-text transition-[border-color] hover:border-border-strong"
          >
            <Square className="size-3.5 fill-current" aria-hidden="true" />
            {t.end}
          </button>
        )}
      </div>
    </header>
  );
}

function formatElapsed(s: number): string {
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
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

const askResponse = z.union([
  z.object({ answer: z.string().min(1).max(1000) }),
  z.object({ error: z.object({ message: z.string() }) }),
]);

type Ask =
  | { state: "closed" }
  | { state: "open" }
  | { state: "sending"; question: string }
  | { state: "answered"; answer: string };

/** Tela da aula ao vivo (Aula.dc.html): Orbe, plano, lousa, legenda, controles e pergunta. */
export function LiveLesson({
  script,
  notice,
  onEnd,
  voice,
  label,
  onRaiseHand,
  onFinished,
  afterEnd,
  autoStart = false,
}: {
  script: LessonScript;
  notice: string | null;
  onEnd: () => void;
  /** Voz da aula (padrão: navegador). Aulas prontas usam a voz gravada. */
  voice?: VoiceProvider;
  /** Rótulo do topo (padrão: "Aula ao vivo"). */
  label?: string;
  /** "Levantar a mão": chama o Orbe ao vivo. */
  onRaiseHand?: () => void;
  /** Chamado uma vez quando a aula chega ao fim. */
  onFinished?: () => void;
  /** Conteúdo mostrado abaixo da lousa quando a aula acaba. */
  afterEnd?: ReactNode;
  /** Começa a explicar sozinha (Aula com o Orbe: o aluno já pediu o tema). */
  autoStart?: boolean;
}) {
  const c = useLessonControls(script, voice);
  const boardRef = useRef<HTMLElement>(null);
  const fullscreen = useFullscreen(boardRef);
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStart || autoStarted.current) return;
    autoStarted.current = true;
    if (!c.player.state.playing) c.player.toggle();
  }, [autoStart, c.player]);
  const finishedRef = useRef(false);
  useEffect(() => {
    if (c.ended && !finishedRef.current) {
      finishedRef.current = true;
      onFinished?.();
    }
  }, [c.ended, onFinished]);
  const { state } = c.player;
  const elapsed = useElapsedSeconds();
  const [ask, setAsk] = useState<Ask>({ state: "closed" });
  const [askError, setAskError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function openAsk() {
    // Interrompe já: o passo interrompido é repetido quando a aula continuar.
    if (state.playing) c.player.goTo(state.active >= 0 ? state.active : state.index, false);
    setAskError(null);
    setAsk({ state: "open" });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function send(question: string) {
    setAsk({ state: "sending", question });
    setAskError(null);
    try {
      const res = await fetch("/api/orbe/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topic: script.title,
          context: state.caption.slice(0, 400),
          question,
        }),
      });
      const data = askResponse.safeParse(await res.json());
      if (!data.success) throw new Error("resposta inválida");
      if ("error" in data.data) {
        setAskError(data.data.error.message);
        setAsk({ state: "open" });
        return;
      }
      const answer = data.data.answer;
      setAsk({ state: "answered", answer });
      if (c.voiceActive) void c.voice.speak(answer, { rate: c.speed });
    } catch {
      setAskError(t.networkError);
      setAsk({ state: "open" });
    }
  }

  function toggle() {
    // Voltar à aula apaga a resposta da legenda (e corta a fala dela).
    if (ask.state === "answered") setAsk({ state: "closed" });
    c.player.toggle();
  }

  function end() {
    c.voice.cancel();
    onEnd();
  }

  const caption =
    ask.state === "answered" ? (
      <>
        <span className="font-semibold text-text">{t.answerPrefix}</span> {ask.answer}{" "}
        {!c.ended && <span className="text-muted">{t.resumeHint}</span>}
      </>
    ) : ask.state === "sending" ? (
      t.askThinking
    ) : (
      <>
        <span className="font-semibold text-text">{t.answerPrefix}</span> {state.caption}
      </>
    );

  return (
    <div className="flex flex-col gap-5 land:gap-2">
      <LessonHeader elapsed={elapsed} onEnd={end} label={label} />

      <div className="grid flex-1 gap-5 lg:grid-cols-[300px_minmax(0,1fr)] land:grid-cols-[168px_minmax(0,1fr)] land:gap-2">
        {/* Orbe e plano da aula */}
        <aside className="order-2 flex flex-col gap-5 lg:order-1 land:order-1 land:h-0 land:min-h-full land:gap-2">
          <section className="relative hidden overflow-hidden rounded-card border border-border bg-panel lg:block land:block land:shrink-0">
            <div className="grid aspect-[4/3] place-items-center land:aspect-auto land:pt-2">
              <Mascot
                size={190}
                alt=""
                className={cn(
                  "land:size-[80px]!",
                  state.speaking && !c.reducedMotion && "animate-pulse",
                )}
              />
            </div>
            <div className="flex items-end justify-between gap-2 px-5 pb-4 land:px-2.5 land:pb-2">
              <div>
                <p className="text-xl font-semibold text-text land:text-base">{t.orbeName}</p>
                <p className="text-[13px] text-muted land:hidden">{t.orbeRole}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-border bg-panel-2 px-2.5 py-1 text-xs text-text">
                <i className="size-2 rounded-full bg-success" aria-hidden="true" />
                {t.liveBadge}
              </span>
            </div>
          </section>

          {script.plan.length > 0 && (
            <section className="rounded-card border border-border bg-panel px-4 py-4 land:min-h-0 land:flex-1 land:overflow-y-auto land:px-2 land:py-2.5">
              <h2 className="mb-2 px-2.5 text-sm font-semibold text-text">{t.plan}</h2>
              <PlanList c={c} />
            </section>
          )}
        </aside>

        {/* Lousa */}
        <section
          ref={boardRef}
          aria-label={script.title}
          className="order-1 flex min-w-0 flex-col gap-3 rounded-card-lg border border-border bg-panel p-4 sm:p-6 lg:order-2 land:order-2 land:gap-2 land:p-3 [&:fullscreen]:justify-center [&:fullscreen]:rounded-none [&:fullscreen]:border-0 [&:fullscreen]:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-pill border border-border px-3.5 py-1.5 text-[13px] text-text-soft">
              {script.title}
            </span>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-muted tabular-nums" aria-live="polite">
                {messages.whiteboard.counter(c.shownStep, c.n)}
              </span>
              {fullscreen.supported && (
                <button
                  type="button"
                  onClick={fullscreen.toggle}
                  aria-pressed={fullscreen.active}
                  className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-panel px-4 text-sm text-text transition-[border-color] hover:border-border-strong land:min-h-9"
                >
                  {fullscreen.active ? (
                    <Minimize2 className="size-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="size-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline land:sr-only">
                    {fullscreen.active ? messages.call.exitFullscreen : messages.call.fullscreen}
                  </span>
                  <span className="sr-only sm:hidden">
                    {fullscreen.active ? messages.call.exitFullscreen : messages.call.fullscreen}
                  </span>
                </button>
              )}
            </div>
          </div>

          <h1 className="font-hand text-[34px] leading-none font-bold text-text sm:text-[44px] land:sr-only">
            {script.title}
          </h1>

          <Board
            state={state.board}
            rate={c.speed}
            fading={state.fading}
            instant={!state.playing}
            reducedMotion={c.reducedMotion}
            className="h-[clamp(320px,52vh,560px)] land:h-[max(180px,calc(100dvh-11.5rem))]"
          />
          <StepProgress c={c} />

          <p
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-field border border-border bg-panel-2 px-4 py-2.5 text-[14px] leading-snug text-text-soft land:px-3 land:py-1.5 land:text-xs"
          >
            <i className="mt-1.5 size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
            <span>{caption}</span>
          </p>

          {notice && <p className="text-[13px] text-muted">{notice}</p>}
          {c.ended && afterEnd}
        </section>
      </div>

      {/* Pergunta durante a aula (texto; voz numa próxima etapa) */}
      {(ask.state === "open" || ask.state === "sending") && (
        <form
          className="mx-auto flex w-full max-w-[720px] flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const q = inputRef.current?.value.trim() ?? "";
            if (q && ask.state === "open") void send(q);
          }}
        >
          <label htmlFor="pergunta" className="text-sm font-medium text-text">
            {t.askLabel}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={inputRef}
              id="pergunta"
              maxLength={300}
              autoComplete="off"
              placeholder={t.askPlaceholder}
              disabled={ask.state === "sending"}
              aria-invalid={askError ? true : undefined}
              aria-describedby={askError ? "pergunta-erro" : undefined}
              className={inputClass}
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={ask.state === "sending"}
                className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg disabled:opacity-60"
              >
                <Send className="size-4" aria-hidden="true" />
                {ask.state === "sending" ? t.askThinking : t.askSend}
              </button>
              <Pill onClick={() => setAsk({ state: "closed" })}>{t.askCancel}</Pill>
            </div>
          </div>
          {askError && (
            <p id="pergunta-erro" role="alert" className="text-sm text-danger">
              {askError}
            </p>
          )}
        </form>
      )}

      <PlayerControls
        c={c}
        onToggle={toggle}
        className="justify-center"
        extra={
          <>
            <button
              type="button"
              onClick={openAsk}
              disabled={ask.state === "open" || ask.state === "sending"}
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong bg-panel px-4 text-sm font-semibold text-text transition-[border-color] hover:border-text disabled:opacity-50"
            >
              <MessageCircleQuestion className="size-4" aria-hidden="true" />
              {t.ask}
            </button>
            {onRaiseHand && (
              <button
                type="button"
                onClick={() => {
                  end();
                  onRaiseHand();
                }}
                title={t.raiseHandHint}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border-strong bg-panel px-4 text-sm font-semibold text-text transition-[border-color] hover:border-text"
              >
                <Hand className="size-4" aria-hidden="true" />
                {t.raiseHand}
              </button>
            )}
          </>
        }
      />
    </div>
  );
}
