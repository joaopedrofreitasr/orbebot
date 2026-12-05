import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { canSeeCosts, loadCosts } from "@/lib/costs/server";
import { formatUsd, type CostSummary, type Group } from "@/lib/costs/summarize";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";

const t = messages.costs;

export const metadata: Metadata = { title: `${t.title} · Orbe`, robots: { index: false } };

/** Painel de gastos por função e modelo. Só para COST_ADMIN_EMAILS. `?dias=7|30|90`. */
export default function CostsPage({ searchParams }: PageProps<"/gastos">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <CostsLoader searchParams={searchParams} />
    </Suspense>
  );
}

async function CostsLoader({
  searchParams,
}: {
  searchParams: PageProps<"/gastos">["searchParams"];
}) {
  if (!(await canSeeCosts())) notFound();
  const { dias } = await searchParams;
  const days = t.periods.find((p) => String(p) === dias) ?? 30;
  const report = await loadCosts(days);
  const s = report.all;

  const maxDay = Math.max(...s.byDay.map((d) => d.costUsd), 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.01em]">{t.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.subtitle(days)}</p>
        </div>
        <nav aria-label={t.periodNav} className="flex gap-2">
          {t.periods.map((p) => (
            <Link
              key={p}
              href={`/gastos?dias=${p}`}
              aria-current={p === days ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-pill border px-4 text-[13px] font-semibold",
                p === days
                  ? "border-transparent bg-primary-bg text-primary-fg"
                  : "border-border text-muted hover:text-text",
              )}
            >
              {t.periodLabel(p)}
            </Link>
          ))}
        </nav>
      </header>

      <CatalogPanel s={report.catalog} />
      <PhasePanel id="depois" title={t.afterTitle} note={t.afterNote} s={report.after} />
      <PhasePanel id="antes" title={t.beforeTitle} note={t.beforeNote} s={report.before} />

      <section
        aria-labelledby="por-dia"
        className="flex flex-col gap-3 rounded-card border border-border bg-panel px-6 py-5"
      >
        <h2 id="por-dia" className="text-base font-semibold">
          {t.byDay}
        </h2>
        <ol className="flex flex-col gap-1">
          {[...s.byDay].reverse().map((d) => (
            <li
              key={d.day}
              className="grid grid-cols-[88px_1fr_96px] items-center gap-3 text-[13px]"
            >
              <span className="text-muted tabular-nums">
                {d.day.split("-").reverse().join("/")}
              </span>
              <span aria-hidden="true" className="h-2 rounded-pill bg-bg">
                <span
                  className="block h-2 rounded-pill bg-text"
                  style={{ width: `${maxDay > 0 ? (d.costUsd / maxDay) * 100 : 0}%` }}
                />
              </span>
              <span className="text-right tabular-nums">{formatUsd(d.costUsd)}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function PhasePanel({
  id,
  title,
  note,
  s,
}: {
  id: string;
  title: string;
  note: string;
  s: CostSummary;
}) {
  const c = s.call;
  const numbers = [
    { label: t.total, value: formatUsd(s.totalUsd) },
    {
      label: t.totalWithVoice,
      value: s.totalWithVoiceUsd === null ? "—" : formatUsd(s.totalWithVoiceUsd),
    },
    { label: t.calls, value: String(c.calls) },
    { label: t.perCall, value: c.avgTotalUsd === null ? "—" : formatUsd(c.avgTotalUsd) },
  ];
  const callLines = [
    { label: t.callAvgMinutes, value: t.minutes(c.avgMinutes) },
    { label: t.callClaude, value: formatUsd(c.avgClaudeUsd) },
    { label: t.callVoice, value: c.avgVoiceUsd === null ? "—" : formatUsd(c.avgVoiceUsd) },
    { label: t.callTotal, value: c.avgTotalUsd === null ? "—" : formatUsd(c.avgTotalUsd) },
    { label: t.callHour, value: c.hourUsd === null ? "—" : formatUsd(c.hourUsd) },
  ];
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div>
        <h2 id={id} className="text-xl font-semibold">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted">{note}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numbers.map((n) => (
          <div
            key={n.label}
            className="flex flex-col-reverse gap-0.5 rounded-card border border-border bg-panel px-5 py-4"
          >
            <dt className="text-[13px] text-muted">{n.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n.value}</dd>
          </div>
        ))}
      </dl>

      <section
        aria-labelledby={`${id}-aula`}
        className="flex flex-col gap-3 rounded-card border border-border bg-panel px-6 py-5"
      >
        <h3 id={`${id}-aula`} className="text-base font-semibold">
          {t.callTitle}
        </h3>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {callLines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3 border-b border-border py-1.5">
              <dt className="text-sm text-muted">{l.label}</dt>
              <dd className="text-sm font-semibold tabular-nums">{l.value}</dd>
            </div>
          ))}
        </dl>
        {c.avgVoiceUsd === null && <p className="text-[13px] text-muted">{t.voiceMissing}</p>}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <GroupTable
          title={t.byFeature}
          id={`${id}-funcao`}
          groups={s.byFeature}
          names={t.features}
        />
        <GroupTable title={t.byModel} id={`${id}-modelo`} groups={s.byModel} />
      </div>
    </section>
  );
}

/** Gravação do catálogo: gasto único, mostrado à parte. */
function CatalogPanel({ s }: { s: CostSummary }) {
  if (s.byFeature.length === 0) return null;
  return (
    <section aria-labelledby="catalogo" className="flex flex-col gap-4">
      <div>
        <h2 id="catalogo" className="text-xl font-semibold">
          {t.catalogTitle}
        </h2>
        <p className="mt-1 text-sm text-muted">{t.catalogNote}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="flex flex-col-reverse justify-end gap-0.5 rounded-card border border-border bg-panel px-5 py-4">
          <p className="text-[13px] text-muted">{t.total}</p>
          <p className="text-2xl font-semibold tabular-nums">{formatUsd(s.totalUsd)}</p>
        </div>
        <GroupTable
          title={t.byFeature}
          id="catalogo-funcao"
          groups={s.byFeature}
          names={t.features}
        />
      </div>
    </section>
  );
}

function GroupTable({
  title,
  id,
  groups,
  names,
}: {
  title: string;
  id: string;
  groups: Group[];
  names?: Record<string, string>;
}) {
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-card border border-border bg-panel px-6 py-5"
    >
      <h3 id={id} className="text-base font-semibold">
        {title}
      </h3>
      {groups.length === 0 ? (
        <p className="text-sm text-muted">{t.empty}</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[13px] text-muted">
              <th scope="col" className="py-1.5 font-normal">
                {t.colName}
              </th>
              <th scope="col" className="py-1.5 text-right font-normal">
                {t.colCalls}
              </th>
              <th scope="col" className="py-1.5 text-right font-normal">
                {t.colTokens}
              </th>
              <th scope="col" className="py-1.5 text-right font-normal">
                {t.colCost}
              </th>
              <th scope="col" className="py-1.5 text-right font-normal">
                {t.perItem}
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.key} className="border-t border-border">
                <th scope="row" className="py-2 text-left font-medium [overflow-wrap:anywhere]">
                  {names?.[g.key] ?? g.key}
                </th>
                <td className="py-2 text-right tabular-nums">{g.calls.toLocaleString("pt-BR")}</td>
                <td className="py-2 text-right tabular-nums">{g.tokens.toLocaleString("pt-BR")}</td>
                <td className="py-2 text-right font-semibold tabular-nums">
                  {formatUsd(g.costUsd)}
                </td>
                <td className="py-2 text-right text-muted tabular-nums">
                  {formatUsd(g.calls ? g.costUsd / g.calls : 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
