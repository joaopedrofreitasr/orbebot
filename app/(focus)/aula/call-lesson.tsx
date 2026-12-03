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
import { VOICE_IDS, type VoiceId, type VoiceLabStats } from "@/lib/call/voice-lab";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";

const t = messages.call;

type CallBoard = ReturnType<typeof useCallBoard>;

/** Aula por voz com o Orbe: conversa + lousa que ele escreve enquanto explica. */
export function CallLesson({
  onPreferText,
  voiceLab = false,
}: {
  onPreferText: () => void;
  voiceLab?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const board = useCallBoard({ reducedMotion });
  const call = useOrbeCall({ onBoardRequest: board.handleRequest, onStart: board.reset });
  return (
    <>
      {call.status.name === "live" ? (
        <LiveCall call={call} board={board} reducedMotion={reducedMotion} />
      ) : (
        <Lobby call={call} voiceLab={voiceLab} onPreferText={onPreferText} />
      )}
    </>
  );
}

function Lobby({
  call,
  voiceLab,
  onPreferText,
}: {
  call: ReturnType<typeof useOrbeCall>;
  voiceLab: boolean;
  onPreferText: () => void;
}) {
  const { status } = call;
  const [voice, setVoice] = useState<VoiceId>("atual");
  const startCall = () => void call.start(voiceLab ? voice : undefined);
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

          {voiceLab && status.name !== "connecting" && (
            <VoicePicker value={voice} onChange={setVoice} />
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
  const lastOrbe = call.lines.findLast((l) => l.who === "orbe");

  // Acompanha a conversa: rola até a última fala.
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [call.lines]);

  return (
    // No desktop a aula cabe exatamente na tela (como no protótipo); no celular, rola.
    <div className="flex min-h-dvh flex-col gap-[18px] px-4 py-5 sm:px-6 lg:h-dvh lg:min-h-[720px]">
      <LessonHeader elapsed={elapsed} onEnd={call.end} />

      <main
        id="conteudo"
        className="flex flex-1 flex-col gap-[18px] lg:min-h-0 lg:flex-row lg:items-stretch"
      >
        <h1 className="sr-only">{t.lobbyTitle}</h1>

        {/* Lousa: o centro da aula (como no protótipo, ocupa quase toda a tela) */}
        <section
          aria-label={messages.whiteboard.boardLabel}
          className="flex min-w-0 flex-1 flex-col gap-4 rounded-card-lg border border-border bg-board px-4 py-4 sm:px-7 sm:py-6 lg:order-2"
        >
          <span className="self-start rounded-pill border border-border-strong bg-panel px-5 py-2 text-sm text-text">
            {board.board.title?.text ?? messages.whiteboard.boardLabel}
          </span>
          <Board
            state={board.board}
            rate={1}
            fading={board.fading}
            reducedMotion={reducedMotion}
            className="min-h-[420px] flex-1 rounded-none border-0 bg-transparent shadow-none lg:min-h-0"
          />
          {/* Legenda: a última fala do Orbe */}
          <p className="flex items-start gap-3 rounded-[14px] border border-border bg-panel px-4 py-2.5 text-sm leading-snug text-text-soft">
            <i
              className={cn(
                "mt-1.5 size-2 shrink-0 rounded-full",
                speaking ? "bg-success" : "bg-muted",
              )}
              aria-hidden="true"
            />
            <span>
              <b className="font-semibold text-text">{messages.lesson.orbeName}:</b>{" "}
              {lastOrbe?.text ?? t.boardEmpty}
            </span>
          </p>
          {call.lab && <VoiceLabPanel stats={call.lab} />}
        </section>

        <aside className="flex flex-col gap-[18px] lg:order-1 lg:min-h-0 lg:w-[318px] lg:shrink-0">
          {/* Orbe */}
          <section
            aria-label={messages.lesson.orbeName}
            className="relative flex h-[230px] items-start justify-center overflow-hidden rounded-card-lg border border-border bg-gradient-to-b from-panel-2 to-panel pt-3.5 lg:h-[min(384px,40dvh)] lg:shrink-0"
          >
            <Mascot
              size={170}
              alt=""
              className={cn("lg:hidden", speaking && !reducedMotion && "animate-pulse")}
            />
            <Mascot
              size={250}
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

          {/* Conversa */}
          <section className="flex min-h-[240px] flex-1 flex-col gap-3 rounded-card-lg border border-border bg-panel p-[18px] lg:min-h-0">
            <h2 className="px-1 text-[15px] font-semibold text-text">{t.transcriptTitle}</h2>
            <ol
              ref={listRef}
              aria-live="polite"
              className="flex max-h-[40vh] min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1 lg:max-h-none"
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

      {/* Controles da chamada (no celular, ficam sempre à mão) */}
      <div className="sticky bottom-3 z-10 flex justify-center lg:static">
        <div
          role="toolbar"
          aria-label={t.controls}
          className="flex items-center gap-3.5 rounded-pill border border-border bg-panel px-4 py-2.5"
        >
          <button
            type="button"
            onClick={() => void call.toggleMic()}
            aria-pressed={call.micOn}
            aria-label={call.micOn ? t.micMute : t.micUnmute}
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
          <span className="pr-2 text-sm text-text-soft" aria-hidden="true">
            {call.micOn ? t.micOn : t.micOff}
          </span>
        </div>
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

/** Escolha da voz do Orbe (só no link de teste). */
function VoicePicker({ value, onChange }: { value: VoiceId; onChange: (v: VoiceId) => void }) {
  const lab = t.lab;
  return (
    <fieldset className="w-full rounded-card border border-border bg-panel px-4 py-3 text-left">
      <legend className="px-1 text-sm font-semibold text-text">{lab.title}</legend>
      <p className="mb-2 text-[13px] text-muted">{lab.hint}</p>
      <label htmlFor="voz" className="sr-only">
        {lab.voiceLabel}
      </label>
      <select
        id="voz"
        value={value}
        onChange={(e) => {
          const next = VOICE_IDS.find((v) => v === e.target.value);
          if (next) onChange(next);
        }}
        className={cn(inputClass, "py-2")}
      >
        {VOICE_IDS.map((id) => (
          <option key={id} value={id}>
            {lab.voices[id]}
          </option>
        ))}
      </select>
    </fieldset>
  );
}

/** Quanto o Orbe falou nesta aula (só no link de teste). */
function VoiceLabPanel({ stats }: { stats: VoiceLabStats }) {
  const lab = t.lab;
  const share =
    stats.callSeconds > 0 ? Math.round((stats.ttsSeconds / stats.callSeconds) * 100) : 0;
  return (
    <section
      aria-label={lab.panelLabel}
      className="flex flex-col gap-1 rounded-[14px] border border-dashed border-border-strong px-4 py-2 text-[13px] text-muted"
    >
      <p>
        <b className="font-semibold text-text">{lab.voice}:</b> {lab.voices[stats.voice]}
      </p>
      {stats.issue && (
        <p>
          <b className="font-semibold text-text">{lab.issue}:</b> {stats.issue}
        </p>
      )}
      {stats.fallback && (
        <p role="status" className="text-text">
          {lab.fallback(stats.fallback)}
        </p>
      )}
      <p>
        {lab.speech(stats.ttsSeconds, stats.callSeconds)} ({lab.share(share)}) ·{" "}
        {lab.chars(stats.ttsChars)}
        {stats.turns > 0 && <> · {lab.perTurn(Math.round(stats.ttsChars / stats.turns))}</>}
      </p>
    </section>
  );
}
