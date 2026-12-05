"use client";

import { Library, Maximize2, Menu, Mic, MicOff, Minimize2, PhoneCall, Send } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { Pill } from "@/components/ui/pill";
import { useFullscreen } from "@/components/ui/use-fullscreen";
import { parseLessonScript } from "@/components/whiteboard/schema";
import { useReducedMotion } from "@/components/whiteboard/player-controls";
import { loadCatalogLesson } from "@/lib/catalog/actions";
import { pickLine } from "@/lib/catalog/orbe-lines";
import type { CatalogLesson } from "@/lib/catalog/server";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { BrowserVoice } from "@/lib/voice/browser-voice";
import { RecordedVoice } from "@/lib/voice/recorded-voice";
import { useSpeechInput } from "@/lib/voice/speech-input";
import { LessonHeader } from "./live-lesson";

const t = messages.orbeClass;

type Clip = { text: string; url: string };

type Stage =
  | { name: "lobby" }
  | { name: "joining" }
  | { name: "ask" }
  | { name: "searching"; request: string }
  | { name: "suggest"; options: { slug: string; title: string }[] }
  | { name: "error" };

const clipSchema = z.object({ text: z.string(), url: z.string() });
const lessonSchema = z.object({
  slug: z.string(),
  title: z.string(),
  script: z.unknown(),
  clips: z.array(clipSchema),
  closings: z.array(clipSchema),
});
const matchResponse = z.union([
  z.object({ kind: z.literal("match"), lesson: lessonSchema }),
  z.object({
    kind: z.literal("suggest"),
    options: z.array(z.object({ slug: z.string(), title: z.string() })),
  }),
  z.object({ kind: z.literal("off_topic") }),
  z.object({ error: z.object({ message: z.string() }) }),
]);

/** Valida o roteiro que veio da rede antes de tocar (nunca desenha JSON não validado). */
function toLesson(lesson: z.infer<typeof lessonSchema>): CatalogLesson | null {
  const script = parseLessonScript(lesson.script);
  return script.ok ? { ...lesson, script: script.script } : null;
}

/**
 * Aula com o Orbe: a tela da aula (lousa, Orbe no canto, plano, tela cheia).
 * O aluno entra, o Orbe cumprimenta com a voz gravada e pergunta o tema; o
 * pedido (escrito ou falado) vira uma das aulas prontas do catálogo.
 */
export function OrbeClass({
  lineClips,
  onLesson,
  onLibrary,
  onJoin,
}: {
  lineClips: Clip[];
  /** O aluno entrou na aula (o menu do app sai de cena). */
  onJoin?: () => void;
  onLesson: (lesson: CatalogLesson) => void;
  onLibrary?: () => void;
}) {
  const [stage, setStage] = useState<Stage>({ name: "lobby" });
  const [caption, setCaption] = useState<string>(t.idleCaption);
  const [speaking, setSpeaking] = useState(false);
  const [topic, setTopic] = useState("");
  const reducedMotion = useReducedMotion();
  const boardRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fullscreen = useFullscreen(boardRef);
  const voice = useMemo(() => new RecordedVoice(lineClips, new BrowserVoice()), [lineClips]);

  const say = useCallback(
    async (text: string) => {
      setCaption(text);
      setSpeaking(true);
      await voice.speak(text, { rate: 1 });
      setSpeaking(false);
    },
    [voice],
  );

  async function join() {
    setStage({ name: "joining" });
    setCaption(t.joining);
    onJoin?.();
    // A "entrada" na aula: um instante de conexão, como numa chamada.
    await new Promise((r) => setTimeout(r, reducedMotion ? 300 : 1600));
    setStage({ name: "ask" });
    requestAnimationFrame(() => inputRef.current?.focus());
    await say(pickLine("greeting"));
  }

  const request = useCallback(
    async (text: string) => {
      const wanted = text.trim();
      if (wanted.length < 2) return;
      voice.cancel();
      setTopic("");
      setStage({ name: "searching", request: wanted });
      setCaption(t.searchingCaption);
      try {
        const res = await fetch("/api/orbe/match", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ request: wanted.slice(0, 200) }),
        });
        const data = matchResponse.safeParse(await res.json());
        if (!data.success) throw new Error("resposta inválida");
        const r = data.data;
        if ("error" in r) {
          setCaption(r.error.message);
          setStage({ name: "error" });
          return;
        }
        if (r.kind === "match") {
          const lesson = toLesson(r.lesson);
          if (!lesson) throw new Error("aula inválida");
          await say(pickLine("found"));
          onLesson(lesson);
          return;
        }
        if (r.kind === "off_topic" || r.options.length === 0) {
          setStage({ name: "ask" });
          await say(pickLine("offTopic"));
          return;
        }
        setStage({ name: "suggest", options: r.options });
        await say(pickLine("suggest"));
      } catch {
        setCaption(t.error);
        setStage({ name: "error" });
      }
    },
    [onLesson, say, voice],
  );

  async function choose(slug: string) {
    voice.cancel();
    setStage({ name: "searching", request: "" });
    setCaption(t.searchingCaption);
    const lesson = await loadCatalogLesson(slug).catch(() => null);
    if (!lesson) {
      setCaption(t.error);
      setStage({ name: "error" });
      return;
    }
    await say(pickLine("found"));
    onLesson(lesson);
  }

  const mic = useSpeechInput((text) => void request(text));
  const live = stage.name !== "lobby";
  const busy = stage.name === "searching" || stage.name === "joining";
  const micError =
    mic.error === "denied"
      ? t.micDenied
      : mic.error === "no_speech"
        ? t.micNoSpeech
        : mic.error === "failed"
          ? t.micFailed
          : null;

  const boardText =
    stage.name === "lobby"
      ? t.boardIdle
      : stage.name === "joining"
        ? t.boardJoining
        : stage.name === "searching"
          ? stage.request || t.boardSearching
          : stage.name === "suggest"
            ? t.boardSuggest
            : t.boardAsk;

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col gap-[18px] lg:h-[calc(100dvh-3.5rem)] lg:min-h-0 land:h-[calc(100dvh-1rem)] land:min-h-0 land:gap-2">
      <LessonHeader label={t.title} />

      <div className="flex flex-1 flex-col gap-[18px] lg:min-h-0 lg:flex-row lg:items-stretch land:min-h-0 land:flex-row land:items-stretch land:gap-2">
        <h1 className="sr-only">{t.title}</h1>

        {/* Lousa */}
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
              {messages.whiteboard.boardLabel}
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

          {/* O que o Orbe "escreve" na lousa enquanto a aula não começa */}
          <div className="flex min-h-[260px] flex-1 flex-col items-center justify-center gap-6 px-2 text-center lg:min-h-0 land:min-h-0 land:gap-3">
            <p
              key={boardText}
              className={cn(
                "font-hand text-[34px] leading-tight font-bold text-text sm:text-[46px] land:text-[28px]",
                !reducedMotion && "motion-safe:animate-[fade-up_500ms_ease-out]",
                busy && !reducedMotion && "motion-safe:animate-pulse",
              )}
            >
              {boardText}
            </p>
            {stage.name === "joining" && <JoiningDots reducedMotion={reducedMotion} />}
            {stage.name === "suggest" && (
              <ul className="flex w-full max-w-[560px] flex-col gap-2.5">
                {stage.options.map((o) => (
                  <li key={o.slug}>
                    <button
                      type="button"
                      onClick={() => void choose(o.slug)}
                      className="w-full rounded-field border border-border-strong bg-panel px-5 py-3.5 text-left text-base font-medium text-text transition-[border-color] hover:border-text land:py-2 land:text-sm"
                    >
                      {o.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Legenda: a última fala do Orbe */}
          <p
            aria-live="polite"
            role={stage.name === "error" ? "alert" : undefined}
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
                (speaking || busy) && !reducedMotion && "animate-pulse",
              )}
            />
            <div className="absolute inset-x-[18px] bottom-3.5 flex items-end justify-between gap-2 land:inset-x-2.5 land:bottom-2">
              <div>
                <p className="text-2xl leading-tight font-semibold text-text land:text-base">
                  {messages.lesson.orbeName}
                </p>
                <p className="text-[13px] text-muted land:hidden">{messages.lesson.orbeRole}</p>
              </div>
              {live && stage.name !== "joining" && (
                <span className="inline-flex items-center gap-1.5 rounded-pill border border-border bg-panel-2 px-2.5 py-1 text-xs text-text">
                  <i className="size-2 rounded-full bg-success" aria-hidden="true" />
                  {messages.lesson.liveBadge}
                </span>
              )}
            </div>
          </section>

          {/* Plano da aula: preenchido quando a aula começa */}
          <section className="flex flex-col gap-1.5 rounded-card-lg border border-border bg-panel px-[18px] pt-[18px] pb-3.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto land:min-h-0 land:flex-1 land:overflow-y-auto land:px-2.5 land:pt-2.5 land:pb-2">
            <h2 className="flex items-center gap-3 px-1 pb-2 text-[15px] font-semibold text-text">
              <Menu className="size-5" aria-hidden="true" />
              {messages.lesson.plan}
            </h2>
            <p className="px-1 text-sm text-muted">{t.planEmpty}</p>
          </section>
        </aside>
      </div>

      {/* Barra de baixo: entrar; depois, o pedido do tema (escrito ou falado) */}
      {stage.name === "lobby" || stage.name === "joining" ? (
        <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-end gap-x-4 gap-y-2 md:bottom-3 lg:static land:static">
          {onLibrary && (
            <Pill onClick={onLibrary} className="mr-auto">
              <Library className="size-4" aria-hidden="true" />
              {t.allLessons}
            </Pill>
          )}
          <p className="hidden text-[13px] text-muted sm:block land:hidden">{t.hint}</p>
          <button
            type="button"
            onClick={() => void join()}
            disabled={stage.name === "joining"}
            className="inline-flex min-h-14 items-center gap-2.5 rounded-pill bg-success px-7 text-base font-semibold text-[#0a0a0a] shadow-lg transition-[filter] hover:brightness-110 disabled:opacity-70 land:min-h-11 land:px-5 land:text-sm"
          >
            <PhoneCall className="size-5" aria-hidden="true" />
            {stage.name === "joining" ? t.joining : t.join}
          </button>
        </div>
      ) : (
        <form
          className="sticky bottom-20 z-10 mx-auto flex w-full max-w-[820px] flex-col gap-2 motion-safe:animate-[fade-up_400ms_ease-out] md:bottom-3 lg:static land:static"
          onSubmit={(e) => {
            e.preventDefault();
            void request(topic);
          }}
        >
          <div className="flex items-center gap-2 rounded-pill border border-border bg-panel p-2 shadow-lg">
            {mic.supported && (
              <button
                type="button"
                onClick={mic.listening ? mic.stop : mic.start}
                disabled={busy}
                aria-pressed={mic.listening}
                aria-label={mic.listening ? t.micStop : t.micStart}
                title={mic.listening ? t.micStop : t.micStart}
                className={cn(
                  "grid size-12 shrink-0 place-items-center rounded-full border transition-[background-color] disabled:opacity-50 land:size-10",
                  mic.listening
                    ? "border-transparent bg-success text-[#0a0a0a] motion-safe:animate-pulse"
                    : "border-border bg-panel-3 text-text",
                )}
              >
                {mic.listening ? (
                  <MicOff className="size-5" aria-hidden="true" />
                ) : (
                  <Mic className="size-5" aria-hidden="true" />
                )}
              </button>
            )}
            <label htmlFor="tema-orbe" className="sr-only">
              {t.topicLabel}
            </label>
            <input
              ref={inputRef}
              id="tema-orbe"
              value={mic.listening ? mic.transcript : topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={mic.listening ? t.listening : t.topicPlaceholder}
              maxLength={200}
              autoComplete="off"
              disabled={busy}
              className={cn(inputClass, "min-h-11 flex-1 border-0 bg-transparent")}
            />
            <button
              type="submit"
              disabled={busy || topic.trim().length < 2}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-pill bg-primary-bg px-5 text-sm font-semibold text-primary-fg disabled:opacity-50"
            >
              <Send className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t.send}</span>
              <span className="sr-only sm:hidden">{t.send}</span>
            </button>
          </div>
          {micError && (
            <p role="alert" className="px-4 text-sm text-danger">
              {micError}
            </p>
          )}
          {stage.name === "ask" && (
            <div
              role="group"
              aria-label={t.suggestionsLabel}
              className="flex flex-wrap justify-center gap-2 land:hidden"
            >
              {messages.lesson.suggestions.map((s) => (
                <Pill key={s} onClick={() => void request(s)}>
                  {s}
                </Pill>
              ))}
            </div>
          )}
          {(stage.name === "suggest" || stage.name === "error") && (
            <div className="flex flex-wrap justify-center gap-2">
              <Pill
                onClick={() => {
                  setStage({ name: "ask" });
                  setCaption(messages.orbeClass.boardAsk);
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
              >
                {t.otherTopic}
              </Pill>
              {onLibrary && (
                <Pill onClick={onLibrary}>
                  <Library className="size-4" aria-hidden="true" />
                  {t.allLessons}
                </Pill>
              )}
            </div>
          )}
        </form>
      )}
    </div>
  );
}

/** Três pontinhos de "conectando". */
function JoiningDots({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <span className="flex gap-2" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <i
          key={i}
          className={cn("size-3 rounded-full bg-text", !reducedMotion && "animate-bounce")}
          style={{ animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}
