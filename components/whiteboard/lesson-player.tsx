"use client";

import { Mascot } from "@/components/ui/mascot";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import type { VoiceProvider } from "@/lib/voice/voice-provider";
import { Board } from "./board";
import { PlanList, PlayerControls, useLessonControls } from "./player-controls";
import type { LessonScript } from "./schema";

const t = messages.whiteboard;

type LessonPlayerProps = {
  script: LessonScript;
  /** Troque por outra implementação (ex.: LiveKit) sem mexer na lousa. */
  voice?: VoiceProvider;
};

/** Lousa + legenda + controles + roteiro (página de demonstração). */
export function LessonPlayer({ script, voice }: LessonPlayerProps) {
  const c = useLessonControls(script, voice);
  const { state, goTo } = c.player;

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3.5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-hand text-[34px] leading-none font-bold text-text sm:text-[40px]">
            {script.title}
          </h2>
          <span className="shrink-0 text-[13px] text-muted tabular-nums" aria-live="polite">
            {t.counter(c.shownStep, c.n)}
          </span>
        </div>

        <Board
          state={state.board}
          rate={c.speed}
          fading={state.fading}
          instant={!state.playing}
          reducedMotion={c.reducedMotion}
          className="h-[clamp(360px,58vh,600px)]"
        />

        <StepProgress c={c} />

        {/* Legenda: a mesma frase que o Orbe fala */}
        <div className="flex min-h-[74px] items-center gap-3.5 rounded-card border border-border bg-panel px-4 py-3">
          <Mascot
            size={52}
            alt=""
            className={cn("rounded-full", state.speaking && !c.reducedMotion && "animate-pulse")}
          />
          <p className="text-[15px] leading-snug text-text-soft" aria-live="polite">
            {state.caption}
          </p>
        </div>

        <PlayerControls c={c} />
      </div>

      {/* Plano e roteiro */}
      <aside className="flex flex-col gap-4">
        {script.plan.length > 0 && (
          <section className="rounded-card border border-border bg-panel px-5 py-4">
            <h3 className="mb-2 text-[13px] font-semibold text-muted">{t.plan}</h3>
            <PlanList c={c} />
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

/** Barrinhas de progresso, uma por passo. */
export function StepProgress({ c }: { c: ReturnType<typeof useLessonControls> }) {
  const { state } = c.player;
  return (
    <div className="flex gap-1" aria-hidden="true">
      {c.script.steps.map((_, i) => (
        <i
          key={i}
          className={cn(
            "h-1 flex-1 rounded-pill",
            i < state.index ? "bg-text" : i === state.active ? "bg-warning" : "bg-border",
          )}
        />
      ))}
    </div>
  );
}
