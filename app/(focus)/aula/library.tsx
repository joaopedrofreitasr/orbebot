"use client";

import { Keyboard, PhoneCall, Play } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Mascot } from "@/components/ui/mascot";
import { CATALOG_TRACKS } from "@/lib/catalog/topics";
import type { CatalogItem } from "@/lib/catalog/server";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { LessonHeader } from "./live-lesson";

const t = messages.library;

/** Aulas prontas por trilha (filtro por ano) + atalho para o ao vivo. */
export function Library({
  catalog,
  onLive,
  onType,
}: {
  catalog: CatalogItem[];
  onLive: () => void;
  onType: () => void;
}) {
  const [grade, setGrade] = useState<number | null>(null);
  const grades = useMemo(() => [...new Set(catalog.map((c) => c.grade))].sort(), [catalog]);
  const visible = grade ? catalog.filter((c) => c.grade === grade) : catalog;
  const tracks = CATALOG_TRACKS.map((tr) => ({
    ...tr,
    items: visible.filter((c) => c.track === tr.slug),
  })).filter((tr) => tr.items.length > 0);

  return (
    <div className="flex min-h-dvh flex-col gap-6 px-4 py-5 sm:px-6">
      <LessonHeader label={t.title} />
      <main id="conteudo" className="mx-auto flex w-full max-w-[1100px] flex-col gap-6">
        <section className="flex flex-col items-start gap-4 rounded-card-lg border border-border bg-panel p-5 sm:flex-row sm:items-center sm:p-6">
          <Mascot size={88} priority />
          <div className="flex-1">
            <h1 className="text-[26px] font-semibold tracking-tight text-text">{t.title}</h1>
            <p className="mt-1 text-[15px] text-muted">{t.subtitle}</p>
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            <p className="text-[13px] text-muted">{t.liveHint}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLive}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-text px-5 text-sm font-semibold text-bg"
              >
                <PhoneCall className="size-4" aria-hidden="true" />
                {t.live}
              </button>
              <button
                type="button"
                onClick={onType}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-sm text-text hover:border-border-strong"
              >
                <Keyboard className="size-4" aria-hidden="true" />
                {t.typeTopic}
              </button>
            </div>
          </div>
        </section>

        {grades.length > 1 && (
          <div role="group" aria-label={t.filterLabel} className="flex flex-wrap gap-2">
            {[null, ...grades].map((g) => (
              <button
                key={g ?? "todos"}
                type="button"
                aria-pressed={grade === g}
                onClick={() => setGrade(g)}
                className={cn(
                  "min-h-11 rounded-pill border px-4 text-sm",
                  grade === g
                    ? "border-text bg-text font-semibold text-bg"
                    : "border-border text-text-soft hover:border-border-strong",
                )}
              >
                {g ? t.gradeLabel(g) : t.allGrades}
              </button>
            ))}
          </div>
        )}

        {tracks.map((tr) => (
          <section
            key={tr.slug}
            aria-labelledby={`trilha-${tr.slug}`}
            className="flex flex-col gap-3"
          >
            <h2 id={`trilha-${tr.slug}`} className="text-[15px] font-semibold text-text">
              {tr.title}
            </h2>
            <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {tr.items.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/aula?aula=${item.slug}`}
                    className="group flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-panel px-4 py-3 hover:border-border-strong"
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full border border-border-strong text-text group-hover:bg-text group-hover:text-bg"
                    >
                      <Play className="size-4" />
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15px] font-medium text-text">{item.title}</span>
                      <span className="text-[12px] text-muted">{t.gradeLabel(item.grade)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>
    </div>
  );
}
