"use client";

import { ChevronDown, Keyboard, PhoneCall, Play, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Mascot } from "@/components/ui/mascot";
import { CATALOG_TRACKS, catalogTopic, normalizeTitle } from "@/lib/catalog/topics";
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
  const [query, setQuery] = useState("");
  const q = normalizeTitle(query);
  const visible = catalog.filter(
    (c) =>
      (!grade || c.grade === grade) &&
      (!q ||
        normalizeTitle(c.title).includes(q) ||
        normalizeTitle(catalogTopic(c.slug)?.theme ?? "").includes(q)),
  );
  const tracks = CATALOG_TRACKS.map((tr) => {
    const items = visible.filter((c) => c.track === tr.slug);
    // Subtemas agrupados pelo tema (na ordem da trilha).
    const themes = new Map<string, CatalogItem[]>();
    for (const item of items) {
      const theme = catalogTopic(item.slug)?.theme ?? "";
      themes.set(theme, [...(themes.get(theme) ?? []), item]);
    }
    return { ...tr, count: items.length, themes: [...themes.entries()] };
  }).filter((tr) => tr.count > 0);

  return (
    <div className="flex flex-col gap-6">
      <LessonHeader label={t.title} />
      <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-6">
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

        <label className="relative flex items-center">
          <span className="sr-only">{t.searchLabel}</span>
          <Search
            className="pointer-events-none absolute left-4 size-4 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="min-h-12 w-full rounded-pill border border-border bg-panel pr-4 pl-11 text-[15px] text-text placeholder:text-muted focus:border-border-strong"
          />
        </label>

        {tracks.length === 0 && <p className="text-sm text-muted">{t.noResults}</p>}

        {tracks.map((tr) => (
          <details
            key={`${tr.slug}-${q ? "busca" : "lista"}`}
            open={Boolean(q) || tracks.length === 1}
            className="group/trilha rounded-card border border-border bg-panel"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-5 py-3 [&::-webkit-details-marker]:hidden">
              <h2 className="text-[15px] font-semibold text-text">{tr.title}</h2>
              <span className="flex items-center gap-2 text-[13px] text-muted">
                {t.lessonCount(tr.count)}
                <ChevronDown
                  className="size-4 transition-transform group-open/trilha:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </span>
            </summary>
            <div className="flex flex-col gap-4 px-5 pb-5">
              {tr.themes.map(([theme, items]) => (
                <div key={theme || "geral"} className="flex flex-col gap-2">
                  {theme && (
                    <h3 className="text-[12px] font-semibold tracking-[0.08em] text-muted uppercase">
                      {theme}
                    </h3>
                  )}
                  <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((item) => {
                      const length = catalogTopic(item.slug)?.length;
                      return (
                        <li key={item.slug}>
                          <Link
                            href={`/aula?aula=${item.slug}`}
                            className="group flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-bg px-4 py-3 hover:border-border-strong"
                          >
                            <span
                              aria-hidden="true"
                              className="grid size-9 shrink-0 place-items-center rounded-full border border-border-strong text-text group-hover:bg-text group-hover:text-bg"
                            >
                              <Play className="size-4" />
                            </span>
                            <span className="flex-1">
                              <span className="block text-[15px] font-medium text-text">
                                {item.title}
                              </span>
                              <span className="text-[12px] text-muted">
                                {t.gradeLabel(item.grade)}
                                {length ? ` · ${t.lengthLabel[length]}` : ""}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
