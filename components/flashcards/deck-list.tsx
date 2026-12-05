import Link from "next/link";
import type { DeckSummary } from "@/lib/flashcards/deck";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";

const t = messages.flashcards;

/** Coluna de baralhos: cartões, vencidos e quanto está em dia. */
export function DeckList({
  decks,
  selectedId,
}: {
  decks: DeckSummary[];
  selectedId: string | null;
}) {
  return (
    <nav aria-label={t.decks} className="flex flex-col gap-2.5">
      <h2 className="px-1 text-[11px] font-semibold tracking-[0.08em] text-faint uppercase">
        {t.decks}
      </h2>
      <ul className="flex flex-col gap-2.5">
        {decks.map((d) => {
          const active = d.id === selectedId;
          const upToDate = d.total ? Math.round(((d.total - d.due) / d.total) * 100) : 0;
          return (
            <li key={d.id}>
              <Link
                href={`/flashcards?d=${d.id}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block rounded-2xl border px-4 py-3.5",
                  active
                    ? "border-[#3a3a41] bg-[#1d1d21]"
                    : "border-border bg-panel hover:border-border-strong",
                )}
              >
                <span className="block text-[15px] font-semibold">{d.title}</span>
                <span
                  className={cn(
                    "mt-0.5 block text-[13px]",
                    active ? "text-[#a1a1aa]" : "text-muted",
                  )}
                >
                  {t.deckStats(d.total, d.due)}
                </span>
                <span
                  role="progressbar"
                  aria-label={t.deckProgress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={upToDate}
                  className={cn(
                    "mt-2.5 block h-[5px] rounded-[3px]",
                    active ? "bg-[#2e2e34]" : "bg-border",
                  )}
                >
                  <span
                    className={cn("block h-[5px] rounded-[3px]", active ? "bg-text" : "bg-muted")}
                    style={{ width: `${upToDate}%` }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
