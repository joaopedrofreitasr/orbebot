import { RichText } from "@/components/chat/rich-text";
import { messages } from "@/lib/i18n/pt-BR";
import type {
  ExerciseListContent,
  MaterialContent,
  SummaryContent,
  TopicMapContent,
} from "@/lib/materials/schema";

const t = messages.materials;

/** Mostra um material já validado (resumo, mapa mental ou lista). */
export function MaterialView({ material }: { material: MaterialContent }) {
  switch (material.kind) {
    case "summary":
      return <SummaryView s={material.content} />;
    case "topic_map":
      return <TopicMapView m={material.content} />;
    case "exercise_list":
      return <ExerciseListView l={material.content} />;
  }
}

function SummaryView({ s }: { s: SummaryContent }) {
  return (
    <div className="flex flex-col gap-6 text-[15px] leading-relaxed text-text-soft">
      <div className="text-[17px] text-text">
        <RichText text={s.intro} />
      </div>
      {s.sections.map((sec) => (
        <section key={sec.heading} className="flex flex-col gap-2">
          <h2 className="text-[17px] font-semibold text-text">{sec.heading}</h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-muted">
            {sec.points.map((p, i) => (
              <li key={i}>
                <RichText text={p} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {s.formulas.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[17px] font-semibold text-text">{t.formulas}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {s.formulas.map((f, i) => (
              <li key={i} className="rounded-2xl border border-border bg-[#0b0b0d] px-4 py-3">
                <div className="text-[18px] text-text">
                  <RichText text={`$${f.latex}$`} />
                </div>
                <div className="mt-1 text-[13px] text-muted">
                  <RichText text={f.meaning} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {s.tips.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-[#4a3a1a] bg-[#181208] px-4 py-3">
          <h2 className="text-[15px] font-semibold text-[#f5c97a]">{t.tips}</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-[#f5c97a]">
            {s.tips.map((tip, i) => (
              <li key={i}>
                <RichText text={tip} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TopicMapView({ m }: { m: TopicMapContent }) {
  return (
    <div className="flex flex-col items-center gap-6">
      <p className="rounded-pill border-2 border-text bg-[#1d1d21] px-6 py-3 text-center text-[19px] font-semibold text-text">
        {m.center}
      </p>
      <ul className="grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label={m.center}>
        {m.branches.map((b) => (
          <li
            key={b.label}
            className="relative flex flex-col gap-2 rounded-2xl border border-border-strong bg-panel-2 px-4 py-3.5 before:absolute before:-top-4 before:left-1/2 before:h-4 before:w-px before:bg-border-strong"
          >
            <h2 className="text-[15px] font-semibold text-text">{b.label}</h2>
            <ul className="flex flex-col gap-1.5 text-[14px] text-text-soft">
              {b.children.map((c, i) => (
                <li key={i} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-muted"
                  />
                  <span>
                    <RichText text={c} />
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExerciseListView({ l }: { l: ExerciseListContent }) {
  return (
    <ol className="flex flex-col gap-4">
      {l.exercises.map((e, i) => (
        <li
          key={i}
          className="flex flex-col gap-3 rounded-2xl border border-border bg-panel-2 px-5 py-4"
        >
          <h2 className="text-[13px] font-semibold tracking-wide text-muted uppercase">
            {t.exercise(i + 1)}
          </h2>
          <div className="text-[16px] leading-relaxed text-text">
            <RichText text={e.statement} />
          </div>
          {/* Método socrático: primeiro a pista, a resposta só se o aluno pedir. */}
          <details className="group rounded-xl border border-border px-4 py-2 print:hidden">
            <summary className="min-h-9 cursor-pointer py-1.5 text-[13px] font-semibold text-text">
              {t.hint}
            </summary>
            <div className="pb-2 text-[14px] text-text-soft">
              <RichText text={e.hint} />
            </div>
          </details>
          <details className="rounded-xl border border-border px-4 py-2">
            <summary className="min-h-9 cursor-pointer py-1.5 text-[13px] font-semibold text-text">
              {t.showAnswer}
            </summary>
            <div className="flex flex-col gap-2 pb-2 text-[14px] text-text-soft">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <b className="font-semibold text-[#8ee6b4]">{t.answer}:</b>
                <RichText text={e.answer} />
              </div>
              <div>
                <b className="font-semibold text-text">{t.solution}</b>
                <RichText text={e.solution} />
              </div>
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}
