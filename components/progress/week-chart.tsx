import { messages } from "@/lib/i18n/pt-BR";
import { formatStudyTime, type DayTime } from "@/lib/progress/compute";
import { cn } from "@/lib/utils";

const t = messages.progress;

/** Barras do tempo de estudo dos últimos 7 dias (hoje em destaque). */
export function WeekChart({ days }: { days: DayTime[] }) {
  const total = days.reduce((a, d) => a + d.seconds, 0);
  const max = Math.max(...days.map((d) => d.seconds), 1);

  return (
    <section
      aria-labelledby="semana-titulo"
      className="flex flex-col gap-3.5 rounded-card border border-border bg-panel px-6 py-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="semana-titulo" className="text-base font-semibold">
          {t.weekTitle}
        </h2>
        <span className="text-[13px] whitespace-nowrap text-muted tabular-nums">
          {formatStudyTime(total)}
        </span>
      </div>

      {total === 0 && <p className="text-sm text-muted">{t.weekEmpty}</p>}

      <ol className="grid grid-cols-7 gap-2 sm:gap-3">
        {days.map((d) => {
          const name = d.today ? t.today : (t.weekdays[d.weekday] ?? "");
          return (
            <li key={d.key} className="flex flex-col items-center gap-1.5">
              <span className="sr-only">
                {name}: {formatStudyTime(d.seconds)}
              </span>
              <div
                aria-hidden="true"
                className="flex h-[170px] w-full flex-col items-center justify-end gap-1.5 border-b border-border"
              >
                {d.seconds > 0 && (
                  <span
                    className={cn(
                      "text-[10px] whitespace-nowrap tabular-nums sm:text-xs",
                      d.today ? "text-text" : "text-muted",
                    )}
                  >
                    {formatStudyTime(d.seconds, true)}
                  </span>
                )}
                <span
                  className={cn(
                    "w-full max-w-11 rounded-t-lg",
                    d.today ? "bg-text" : "bg-[#4a4a52]",
                  )}
                  style={{
                    height: d.seconds > 0 ? `${Math.max(4, (d.seconds / max) * 124)}px` : 0,
                  }}
                />
              </div>
              <span
                aria-hidden="true"
                className={cn("text-xs", d.today ? "text-text" : "text-muted")}
              >
                {name}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
