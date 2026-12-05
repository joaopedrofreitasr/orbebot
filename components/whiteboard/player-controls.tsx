"use client";

import {
  Check,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Pill } from "@/components/ui/pill";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { BrowserVoice } from "@/lib/voice/browser-voice";
import { SilentVoice } from "@/lib/voice/silent-voice";
import type { VoiceProvider } from "@/lib/voice/voice-provider";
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

/**
 * Tudo o que a lousa precisa para tocar uma aula: voz (atrás do VoiceProvider),
 * velocidade, movimento reduzido, player e rótulos derivados.
 */
export function useLessonControls(script: LessonScript, voiceProp?: VoiceProvider) {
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
  const player = useWhiteboardPlayer(script, options);
  const { state } = player;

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
  const shownStep = state.active >= 0 ? state.active + 1 : Math.max(1, state.index);
  const currentPlan =
    script.steps[state.active >= 0 ? state.active : Math.max(0, state.index - 1)]?.plan_index ??
    null;

  return {
    script,
    player,
    voice,
    voiceAvailable,
    voiceOn,
    voiceActive: voiceOn && voiceAvailable,
    setVoiceOn,
    speed,
    setSpeed,
    reducedMotion,
    n,
    ended,
    playLabel,
    shownStep,
    currentPlan,
  };
}

export type LessonControls = ReturnType<typeof useLessonControls>;

export function IconButton({
  label,
  children,
  className,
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
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-pill border border-border bg-panel text-text-soft transition-[border-color,color] hover:border-border-strong hover:text-text disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

/** Anterior / Explicar-Pausar / Próximo + velocidade + voz. `extra` entra no fim (ex.: Perguntar). */
export function PlayerControls({
  c,
  onToggle,
  extra,
  className,
}: {
  c: LessonControls;
  /** Substitui o toggle padrão (ex.: para limpar uma resposta na legenda). */
  onToggle?: () => void;
  extra?: React.ReactNode;
  className?: string;
}) {
  const { state, prev, next, toggle } = c.player;
  const PlayIcon = state.playing ? Pause : c.ended ? RotateCcw : Play;
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <IconButton label={t.prev} onClick={prev} disabled={state.index === 0 && !state.playing}>
        <ChevronLeft className="size-5" aria-hidden="true" />
      </IconButton>
      <button
        type="button"
        onClick={onToggle ?? toggle}
        disabled={state.pausing}
        className="inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-pill bg-primary-bg px-[22px] text-sm font-semibold text-primary-fg transition-[filter] hover:brightness-90 disabled:opacity-60"
      >
        <PlayIcon className="size-4" aria-hidden="true" />
        {c.playLabel}
      </button>
      <IconButton label={t.next} onClick={next} disabled={state.index >= c.n}>
        <ChevronRight className="size-5" aria-hidden="true" />
      </IconButton>

      <div role="group" aria-label={t.speed} className="flex items-center gap-1">
        {SPEEDS.map((s) => (
          <Pill
            key={s}
            selected={c.speed === s}
            onClick={() => c.setSpeed(s)}
            className="min-w-14 justify-center px-3 tabular-nums"
          >
            {String(s).replace(".", ",")}×
          </Pill>
        ))}
      </div>

      <Pill
        selected={c.voiceActive}
        disabled={!c.voiceAvailable}
        onClick={() => c.setVoiceOn((v) => !v)}
        className="px-3.5"
      >
        {c.voiceActive ? (
          <Volume2 className="size-4" aria-hidden="true" />
        ) : (
          <VolumeX className="size-4" aria-hidden="true" />
        )}
        {!c.voiceAvailable ? t.voiceUnavailable : c.voiceOn ? t.voiceOn : t.voiceOff}
      </Pill>
      {extra}
    </div>
  );
}

/** Plano da aula: etapas feitas (✓), atual (▶) e futuras (○). */
export function PlanList({ c, className }: { c: LessonControls; className?: string }) {
  const { plan } = c.script;
  if (plan.length === 0) return null;
  const current = c.currentPlan;
  const started = c.player.state.index > 0 || c.player.state.active >= 0;
  return (
    <ol className={cn("flex flex-col gap-1", className)}>
      {plan.map((p, i) => {
        const isCurrent = started && !c.ended && current === i;
        const done = c.ended || (started && current !== null && i < current);
        return (
          <li
            key={i}
            aria-current={isCurrent ? "step" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-field px-2.5 py-1.5 text-sm",
              isCurrent ? "bg-panel-3 font-semibold text-text" : "text-text-soft",
            )}
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border text-xs",
                done
                  ? "border-text bg-text text-bg"
                  : isCurrent
                    ? "border-transparent text-text"
                    : "border-border-strong text-muted",
              )}
            >
              {done ? (
                <Check className="size-3.5" aria-hidden="true" />
              ) : isCurrent ? (
                <Play className="size-3.5 fill-current" aria-hidden="true" />
              ) : null}
            </span>
            {p}
          </li>
        );
      })}
    </ol>
  );
}
