import type { Metadata } from "next";
import { Suspense } from "react";
import { StudyTimer } from "@/components/progress/study-timer";
import { z } from "zod";
import { DeckList } from "@/components/flashcards/deck-list";
import { GenerateDeck } from "@/components/flashcards/generate-deck";
import { ReviewSession, type ReviewCard } from "@/components/flashcards/review-session";
import { requireStudent } from "@/lib/auth/session";
import { summarizeDecks } from "@/lib/flashcards/deck";
import { messages } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";

const t = messages.flashcards;

export const metadata: Metadata = { title: `${t.title} · Orbe` };

const deckRows = z.array(z.object({ id: z.uuid(), title: z.string() }));
const cardRows = z.array(
  z.object({ id: z.uuid(), deck_id: z.uuid(), front: z.string(), back: z.string() }),
);
const stateRows = z.array(
  z.object({
    card_id: z.uuid(),
    due_at: z.string(),
    ease: z.coerce.number(),
    interval_days: z.number().int(),
    reps: z.number().int(),
    lapses: z.number().int(),
  }),
);

/** Flashcards. `?d=<id>` abre um baralho; `?todos=1` estuda mesmo sem vencidos; `?tema=` abre o gerador. */
export default function FlashcardsPage({ searchParams }: PageProps<"/flashcards">) {
  return (
    <>
      <StudyTimer kind="flashcards" />
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <FlashcardsLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function FlashcardsLoader({
  searchParams,
}: {
  searchParams: PageProps<"/flashcards">["searchParams"];
}) {
  const params = await searchParams;
  const requested = z.uuid().safeParse(params.d);
  const studyAll = params.todos === "1";
  const prefill = typeof params.tema === "string" ? params.tema.slice(0, 120) : "";
  await requireStudent();
  const supabase = await createClient();

  // RLS: o aluno só lê os próprios baralhos, cartões e estados.
  const [decksRes, cardsRes, statesRes] = await Promise.all([
    supabase.from("decks").select("id, title").order("created_at", { ascending: false }).limit(50),
    supabase
      .from("cards")
      .select("id, deck_id, front, back")
      .order("position", { ascending: true })
      .limit(3000),
    supabase
      .from("card_states")
      .select("card_id, due_at, ease, interval_days, reps, lapses")
      .limit(3000),
  ]);
  const decks = deckRows.safeParse(decksRes.data ?? []);
  const cards = cardRows.safeParse(cardsRes.data ?? []);
  const states = stateRows.safeParse(statesRes.data ?? []);
  const deckList = decks.success ? decks.data : [];
  const cardList = cards.success ? cards.data : [];
  const stateList = states.success ? states.data : [];

  const now = new Date();
  const summaries = summarizeDecks(deckList, cardList, stateList, now);
  const selected =
    summaries.find((d) => requested.success && d.id === requested.data) ??
    summaries.find((d) => d.due > 0) ??
    summaries[0];

  const stateById = new Map(stateList.map((s) => [s.card_id, s]));
  const session: ReviewCard[] = selected
    ? cardList
        .filter((c) => c.deck_id === selected.id)
        .flatMap((c) => {
          const s = stateById.get(c.id);
          if (!s) return [];
          return [
            {
              id: c.id,
              front: c.front,
              back: c.back,
              dueAt: s.due_at,
              state: {
                ease: s.ease,
                intervalDays: s.interval_days,
                reps: s.reps,
                lapses: s.lapses,
              },
            },
          ];
        })
        .filter((c) => studyAll || new Date(c.dueAt) <= now)
        .sort((a, b) => (studyAll ? 0 : a.dueAt.localeCompare(b.dueAt)))
    : [];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.subtitle}</p>
        </div>
        <GenerateDeck key={prefill} prefill={prefill} />
      </header>

      {summaries.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#33333a] px-5 py-6 text-sm text-muted">
          {t.noDecks}
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <DeckList decks={summaries} selectedId={selected?.id ?? null} />
          {selected && (
            <ReviewSession
              key={`${selected.id}:${studyAll ? "all" : "due"}`}
              deckId={selected.id}
              deckTitle={selected.title}
              cards={session}
              studyAll={studyAll}
            />
          )}
        </div>
      )}
    </div>
  );
}
