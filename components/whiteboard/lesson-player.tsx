"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { BrowserVoice } from "@/lib/voice/browser-voice";
import { SilentVoice } from "@/lib/voice/silent-voice";
import type { VoiceProvider } from "@/lib/voice/voice-provider";
import { Board } from "./board";
import type { LessonScript } from "./schema";
import { useWhiteboardPlayer } from "./use-whiteboard-player";

const t = messages.whiteboard;

export const SPEEDS = [0.75, 1, 1.5] as const;

function subscribeReducedMotion(onChange: () => void): () => void {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/** true se o sistema pede menos movimento. No servidor: false. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

const noopSubscribe = () => () => {};

type LessonPlayerProps = {
  script: LessonScript;
  /** Troque por outra implementação (ex.: LiveKit) sem mexer na lousa. */
  voice?: VoiceProvider;
};

/** Lousa + legenda + controles + roteiro. Usada na demo e, depois, na Aula ao vivo. */
export function LessonPlayer({ script, voice: voiceProp }: LessonPlayerProps) {
  const voice = useMemo(() => voiceProp ?? new BrowserVoice(), [voiceProp]);
  const silentVoice = useMemo(() => new SilentVoice(), []);
  const voiceAvailable = useSyncExternalStore(
    noopSubscribe,
    () => voice.isAvailable(),
    () => false,
  );
  const reducedMotion = useReducedMotion();
  const [voiceOn, setVoiceOn] = useState(true);
  const [speed, setSpeed] = useState<number>(1);

  const options = useMemo(
    () => ({ voice, silentVoice, voiceEnabled: voiceOn && voiceAvailable, speed, reducedMotion }),
    [voice, silentVoice, voiceOn, voiceAvailable, speed, reducedMotion],
  );
  const { state, toggle, prev, next, goTo } = useWhiteboardPlayer(script, options);

  const n = script.steps.length;
  const ended = !state.playing && state.index >= n;
  const playLabel = state.playing
    ? state.pausing
      ? t.pausing
      : t.pause
    : ended
      ? t.replay
      : state.index > 0
        ? t.resume
        : t.play;
  const PlayIcon = state.playing ? Pause : ended ? RotateCcw : Play;
  const shownStep = state.active >= 0 ? state.active + 1 : Math.max(1, state.index);
  const currentPlan =
    script.steps[state.active >= 0 ? state.active : Math.max(0, state.index - 1)]?.plan_index ??
    null;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-hand text-[34px] leading-none font-bold text-text sm:text-[40px]">
            {script.title}
          </h2>
          <span className="shrink-0 text-[13px] text-muted tabular-nums" aria-live="polite">
            {t.counter(shownStep, n)}
          </span>
        </div>

        <Board
          state={state.board}
          rate={speed}
          fading={state.fading}
          instant={!state.playing}
          reducedMotion={reducedMotion}
          className="h-[clamp(360px,58vh,600px)]"
        />

        {/* Progresso por passo */}
        <div className="flex gap-1" aria-hidden="true">
          {script.steps.map((_, i) => (
            <i
              key={i}
              className={cn(
                "h-1 flex-1 rounded-pill",
                i < state.index ? "bg-text" : i === state.active ? "bg-warning" : "bg-border",
              )}
            />
          ))}
        </div>

        {/* Legenda: a mesma frase que o Orbe fala */}
        <div className="flex min-h-[74px] items-center gap-3.5 rounded-card border border-border bg-panel px-4 py-3">
          <Mascot
            size={52}
            alt=""
            className={cn("rounded-full", state.speaking && !reducedMotion && "animate-pulse")}
          />
          <p
            className="text-[15px] leading-snug text-text-soft"
            aria-live="polite"
            aria-label={t.caption}
          >
            {state.caption}
          </p>
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          <IconButton label={t.prev} onClick={prev} disabled={state.index === 0 && !state.playing}>
            <ChevronLeft className="size-5" aria-hidden="true" />
          </IconButton>
          <button
            type="button"
            onClick={toggle}
            disabled={state.pausing}
            className="inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-pill bg-primary-bg px-[22px] text-sm font-semibold text-primary-fg transition-[filter] hover:brightness-90 disabled:opacity-60"
          >
            <PlayIcon className="size-4" aria-hidden="true" />
            {playLabel}
          </button>
          <IconButton label={t.next} onClick={next} disabled={state.index >= n}>
            <ChevronRight className="size-5" aria-hidden="true" />
          </IconButton>

          <div role="group" aria-label={t.speed} className="ml-auto flex items-center gap-1">
            {SPEEDS.map((s) => (
              <Pill
                key={s}
                selected={speed === s}
                onClick={() => setSpeed(s)}
                className="min-w-14 justify-center px-3 tabular-nums"
              >
                {String(s).replace(".", ",")}×
              </Pill>
            ))}
          </div>

          <Pill
            selected={voiceOn && voiceAvailable}
            disabled={!voiceAvailable}
            onClick={() => setVoiceOn((v) => !v)}
            className="px-3.5"
          >
            {voiceOn && voiceAvailable ? (
              <Volume2 className="size-4" aria-hidden="true" />
            ) : (
              <VolumeX className="size-4" aria-hidden="true" />
            )}
            {!voiceAvailable ? t.voiceUnavailable : voiceOn ? t.voiceOn : t.voiceOff}
          </Pill>
        </div>
      </div>

      {/* Plano e roteiro */}
      <aside className="flex flex-col gap-4">
        {script.plan.length > 0 && (
          <section className="rounded-card border border-border bg-panel px-5 py-4">
            <h3 className="mb-2 text-[13px] font-semibold text-muted">{t.plan}</h3>
            <ol className="flex flex-col gap-1">
              {script.plan.map((p, i) => (
                <li
                  key={i}
                  aria-current={currentPlan === i ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-field px-2 py-1.5 text-sm",
                    currentPlan === i ? "bg-panel-3 font-semibold text-text" : "text-text-soft",
                  )}
                >
                  <span className="grid size-6 place-items-center rounded-full border border-border text-xs tabular-nums">
                    {i + 1}
                  </span>
                  {p}
                </li>
              ))}
            </ol>
          </section>
        )}

        <section className="rounded-card border border-border bg-panel px-3 py-4">
          <h3 className="mb-2 px-2 text-[13px] font-semibold text-muted">{t.steps}</h3>
          <ol className="flex max-h-[420px] flex-col gap-1 overflow-y-auto">
            {script.steps.map((step, i) => {
              const done = i < state.index;
              const active = i === state.active;
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => goTo(i, true)}
                    aria-current={active ? "step" : undefined}
                    className={cn(
                      "flex w-full gap-3 rounded-field px-2 py-2 text-left transition-[background-color]",
                      active ? "bg-panel-3" : "hover:bg-panel-2",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full border text-xs tabular-nums",
                        active
                          ? "border-warning text-warning"
                          : done
                            ? "border-text bg-text text-bg"
                            : "border-border text-muted",
                      )}
                    >
                      {i + 1}
                    </span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-sm leading-snug text-text-soft">{step.say}</span>
                      <span className="flex flex-wrap gap-1">
                        {step.do.map((a, j) => (
                          <span
                            key={j}
                            className="rounded-pill border border-border px-2 py-px text-[11px] text-muted"
                          >
                            {t.actionNames[a.type]}
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </aside>
    </div>
  );
}

function IconButton({
  label,
  children,
  ...props
}: { label: string; children: React.ReactNode } & Omit<
  React.ComponentPropsWithoutRef<"button">,
  "aria-label"
>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-11 place-items-center rounded-pill border border-border bg-panel text-text-soft transition-[border-color,color] hover:border-border-strong hover:text-text disabled:opacity-40"
      {...props}
    >
      {children}
    </button>
  );
}
