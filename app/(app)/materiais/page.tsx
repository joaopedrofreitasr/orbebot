import { ArrowLeft, Layers, ListChecks, Play, Plus, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StudyTimer } from "@/components/progress/study-timer";
import { z } from "zod";
import { GenerateMaterial } from "@/components/materials/generate-material";
import { MaterialView } from "@/components/materials/material-view";
import { PrintButton } from "@/components/materials/print-button";
import { requireStudent } from "@/lib/auth/session";
import { listCatalog } from "@/lib/catalog/server";
import { messages } from "@/lib/i18n/pt-BR";
import { deleteMaterial } from "@/lib/materials/actions";
import {
  MATERIAL_KINDS,
  parseMaterial,
  readingMinutes,
  type MaterialContent,
} from "@/lib/materials/schema";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const t = messages.materials;

export const metadata: Metadata = { title: `${t.title} · Orbe` };

const FILTERS = ["all", ...MATERIAL_KINDS, "recorded"] as const;
type Filter = (typeof FILTERS)[number];

const rows = z.array(
  z.object({
    id: z.uuid(),
    kind: z.string(),
    topic: z.string(),
    content: z.unknown(),
    status: z.enum(["draft", "published"]),
  }),
);

type Item = { id: string; topic: string; reviewed: boolean; material: MaterialContent };

/** Materiais. `?m=<id>` abre um material; `?tipo=` filtra; `?tema=` preenche o gerador. */
export default function MaterialsPage({ searchParams }: PageProps<"/materiais">) {
  return (
    <>
      <StudyTimer kind="materials" />
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <MaterialsLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MaterialsLoader({
  searchParams,
}: {
  searchParams: PageProps<"/materiais">["searchParams"];
}) {
  const params = await searchParams;
  const open = z.uuid().safeParse(params.m);
  const filter: Filter = FILTERS.includes(params.tipo as Filter) ? (params.tipo as Filter) : "all";
  const prefill = typeof params.tema === "string" ? params.tema.slice(0, 120) : "";
  await requireStudent();
  const supabase = await createClient();

  // RLS: o aluno só lê os próprios materiais.
  const [materialsRes, catalog] = await Promise.all([
    supabase
      .from("materials")
      .select("id, kind, topic, content, status")
      .order("created_at", { ascending: false })
      .limit(100),
    listCatalog(),
  ]);
  const parsed = rows.safeParse(materialsRes.data ?? []);
  const items: Item[] = (parsed.success ? parsed.data : []).flatMap((r) => {
    const material = parseMaterial(r.kind, r.content);
    return material
      ? [{ id: r.id, topic: r.topic, reviewed: r.status === "published", material }]
      : [];
  });

  if (open.success) {
    const item = items.find((i) => i.id === open.data);
    return item ? <Detail item={item} /> : <p className="text-muted">{t.notFound}</p>;
  }

  const visible =
    filter === "all" || filter === "recorded"
      ? filter === "all"
        ? items
        : []
      : items.filter((i) => i.material.kind === filter);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.subtitle}</p>
        </div>
        <nav aria-label={t.filterLabel} className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={f === "all" ? "/materiais" : `/materiais?tipo=${f}`}
              aria-current={filter === f ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill border px-4 text-[13px]",
                filter === f
                  ? "border-[#3a3a41] bg-[#1d1d21] font-semibold text-text"
                  : "border-border bg-panel text-[#a1a1aa] hover:border-border-strong",
              )}
            >
              {t.filters[f]}
            </Link>
          ))}
        </nav>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label={t.filters[filter]} className="flex flex-col gap-4">
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => (
              <li key={item.id}>
                <MaterialCard item={item} />
              </li>
            ))}
            {(filter === "recorded" || filter === "all") &&
              (filter === "recorded" ? catalog : catalog.slice(0, 2)).map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/aula?aula=${c.slug}`}
                    className="flex h-full flex-col overflow-hidden rounded-[20px] border border-border bg-panel hover:border-border-strong"
                  >
                    <span className="relative grid h-[120px] place-items-center bg-[linear-gradient(160deg,#18181c,#0e0e10)]">
                      <span className="font-hand text-[26px] text-text">{c.title}</span>
                      <span
                        aria-hidden="true"
                        className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-text text-bg"
                      >
                        <Play className="size-4" />
                      </span>
                    </span>
                    <span className="flex flex-col gap-1.5 px-4 py-3">
                      <span className="flex flex-wrap gap-1.5">
                        <Chip>{t.recordedKind}</Chip>
                      </span>
                      <span className="text-[13px] text-muted">{t.playLesson}</span>
                    </span>
                  </Link>
                </li>
              ))}
            {filter === "all" && catalog.length > 2 && (
              <li>
                <Link
                  href="/materiais?tipo=recorded"
                  className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 rounded-[20px] border border-border bg-panel px-4 text-center text-sm text-text hover:border-border-strong"
                >
                  <Play className="size-5" aria-hidden="true" />
                  {t.filters.recorded} ({catalog.length})
                </Link>
              </li>
            )}
            <li>
              <a
                href="#gerar"
                className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-[#33333a] px-4 text-center text-sm text-muted hover:border-border-strong"
              >
                <Plus className="size-5" aria-hidden="true" />
                {t.askNew}
              </a>
            </li>
          </ul>
          {items.length === 0 && filter !== "recorded" && (
            <p className="text-sm text-muted">{t.empty}</p>
          )}
        </section>
        <aside>
          <GenerateMaterial key={prefill} prefill={prefill} />
        </aside>
      </div>
    </div>
  );
}

function Chip({ children, tone }: { children: React.ReactNode; tone?: "ok" | "muted" }) {
  return (
    <span
      className={cn(
        "rounded-pill border px-2.5 py-0.5 text-[11px]",
        tone === "ok"
          ? "border-[#1f4a33] text-[#8ee6b4]"
          : tone === "muted"
            ? "border-border text-muted"
            : "border-border-strong text-text",
      )}
    >
      {children}
    </span>
  );
}

function subtitle(item: Item): string {
  return item.material.kind === "exercise_list"
    ? t.exercisesCount(item.material.content.exercises.length)
    : `${item.topic} · ${t.readingTime(readingMinutes(item.material))}`;
}

function MaterialCard({ item }: { item: Item }) {
  const { material } = item;
  return (
    <Link
      href={`/materiais?m=${item.id}`}
      className="flex h-full flex-col overflow-hidden rounded-[20px] border border-border bg-panel hover:border-border-strong"
    >
      <span className="grid h-[120px] place-items-center bg-[linear-gradient(160deg,#18181c,#0e0e10)] px-4 text-center">
        {material.kind === "topic_map" ? (
          <svg
            width="150"
            height="90"
            viewBox="0 0 150 90"
            fill="none"
            stroke="#c9c9cf"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="75" cy="45" r="16" fill="#1d1d21" />
            <circle cx="22" cy="18" r="9" />
            <circle cx="22" cy="72" r="9" />
            <circle cx="128" cy="18" r="9" />
            <circle cx="128" cy="72" r="9" />
            <path d="M60 38L30 22M60 52L30 68M90 38L120 22M90 52L120 68" />
          </svg>
        ) : (
          <span className="font-hand text-[26px] leading-tight text-text">
            {material.content.title}
          </span>
        )}
      </span>
      <span className="flex flex-col gap-1.5 px-4 py-3">
        <span className="flex flex-wrap gap-1.5">
          <Chip>{t.kinds[material.kind]}</Chip>
          <Chip tone={item.reviewed ? "ok" : "muted"}>{item.reviewed ? t.reviewed : t.byOrbe}</Chip>
        </span>
        <span className="text-[13px] text-muted">
          {material.kind === "topic_map" ? material.content.title : subtitle(item)}
        </span>
      </span>
    </Link>
  );
}

function Detail({ item }: { item: Item }) {
  const { material } = item;
  const tema = encodeURIComponent(item.topic);
  return (
    <article className="mx-auto flex w-full max-w-[860px] flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/materiais"
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t.back}
        </Link>
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <form action={deleteMaterial}>
            <input type="hidden" name="id" value={item.id} />
            <button
              type="submit"
              className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-[13px] text-muted hover:border-danger hover:text-danger"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              {t.remove}
            </button>
          </form>
        </div>
      </div>
      <header className="flex flex-col gap-2">
        <span className="flex flex-wrap gap-1.5">
          <Chip>{t.kinds[material.kind]}</Chip>
          <Chip tone={item.reviewed ? "ok" : "muted"}>{item.reviewed ? t.reviewed : t.byOrbe}</Chip>
        </span>
        <h1 className="font-hand text-[38px] leading-tight font-bold">{material.content.title}</h1>
        <p className="text-sm text-muted">{subtitle(item)}</p>
      </header>
      <MaterialView material={material} />
      <nav className="flex flex-wrap gap-2 border-t border-border pt-5 print:hidden">
        <Link
          href={`/aula?tema=${tema}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-[13px] hover:border-border-strong"
        >
          <Play className="size-4" aria-hidden="true" />
          {t.toLesson}
        </Link>
        <Link
          href={`/flashcards?tema=${tema}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-[13px] hover:border-border-strong"
        >
          <Layers className="size-4" aria-hidden="true" />
          {t.toFlashcards}
        </Link>
        <Link
          href={`/questoes?tema=${tema}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-[13px] hover:border-border-strong"
        >
          <ListChecks className="size-4" aria-hidden="true" />
          {t.toQuestions}
        </Link>
      </nav>
    </article>
  );
}
