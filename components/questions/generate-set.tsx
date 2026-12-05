"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { z } from "zod";
import { FormAlert, inputClass } from "@/components/forms/field";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.questions;
type Level = keyof typeof t.levels;
const LEVELS: Level[] = ["easy", "medium", "hard"];

const replySchema = z.union([
  z.object({ setId: z.uuid() }),
  z.object({ error: z.object({ message: z.string() }) }),
]);

/** "Gerar novo conjunto": tema + nível. Abre já preenchido se veio ?tema=. */
export function GenerateSet({ prefill, defaultLevel }: { prefill: string; defaultLevel: Level }) {
  const router = useRouter();
  const [open, setOpen] = useState(Boolean(prefill));
  const [topic, setTopic] = useState(prefill);
  const [level, setLevel] = useState<Level>(defaultLevel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topicId = useId();
  const levelId = useId();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = topic.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orbe/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: value, level }),
      });
      const reply = replySchema.safeParse(await res.json().catch(() => null));
      if (reply.success && "setId" in reply.data) {
        setOpen(false);
        setTopic("");
        router.push(`/questoes?s=${reply.data.setId}`);
        router.refresh();
        return;
      }
      setError(
        reply.success && "error" in reply.data
          ? reply.data.error.message
          : messages.ai.errors.failed,
      );
    } catch {
      setError(messages.ai.errors.failed);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-text px-[18px] text-[13px] font-semibold text-bg hover:brightness-110"
      >
        <Plus className="size-4" aria-hidden="true" />
        {t.generate}
      </button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      aria-busy={busy}
      className="flex w-full flex-col gap-3 rounded-2xl border border-border bg-panel p-4 md:w-[520px]"
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex flex-1 flex-col gap-1.5">
          <label htmlFor={topicId} className="text-sm font-semibold">
            {t.topicLabel}
          </label>
          <input
            id={topicId}
            autoFocus
            value={topic}
            maxLength={120}
            minLength={3}
            required
            disabled={busy}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={t.topicPlaceholder}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={levelId} className="text-sm font-semibold">
            {t.levelLabel}
          </label>
          <select
            id={levelId}
            value={level}
            disabled={busy}
            onChange={(e) => setLevel(e.target.value as Level)}
            className={inputClass}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {t.levels[l]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="min-h-11 rounded-pill border border-border px-4 text-sm text-muted hover:border-border-strong"
        >
          {t.cancel}
        </button>
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 rounded-pill bg-text px-5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {t.create}
        </button>
      </div>
      <p aria-live="polite" className="text-[13px] text-muted">
        {busy ? t.creating : ""}
      </p>
      {error && <FormAlert>{error}</FormAlert>}
    </form>
  );
}
