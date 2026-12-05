import { Flame, Layers, Medal, Target, Trophy } from "lucide-react";
import { messages } from "@/lib/i18n/pt-BR";
import type { Achievement } from "@/lib/progress/compute";
import { cn } from "@/lib/utils";

const t = messages.progress;

const ICONS = { streak: Flame, answered: Target, run: Trophy, cards: Layers, topics: Medal };

function Badge({ a }: { a: Achievement }) {
  const Icon = ICONS[a.family];
  const text = t.achievement[a.family](a.goal);
  return (
    <li className="flex items-center gap-3 text-sm">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-[42px] shrink-0 place-items-center rounded-xl",
          a.earned
            ? "bg-[#222227] text-text"
            : "border border-dashed border-border-strong text-muted",
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{a.earned ? text.title : t.next(text.title)}</p>
        <p className="text-[13px] text-muted">
          {a.earned ? text.hint : t.nextLeft(a.goal - a.value)}
        </p>
      </div>
    </li>
  );
}

/** Conquistas ganhas e a próxima mais perto. */
export function Achievements({
  earned,
  next,
}: {
  earned: Achievement[];
  next: Achievement | null;
}) {
  return (
    <section
      aria-labelledby="conquistas-titulo"
      className="flex flex-col gap-3 rounded-card border border-border bg-panel px-6 py-5"
    >
      <h2 id="conquistas-titulo" className="text-base font-semibold">
        {t.achievementsTitle}
      </h2>
      {earned.length === 0 && <p className="text-sm text-muted">{t.achievementsEmpty}</p>}
      <ul className="flex flex-col gap-3">
        {earned.map((a) => (
          <Badge key={a.id} a={a} />
        ))}
        {next && <Badge a={next} />}
      </ul>
    </section>
  );
}
