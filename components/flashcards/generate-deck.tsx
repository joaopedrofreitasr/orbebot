"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { FormAlert, inputClass } from "@/components/forms/field";
import { z } from "zod";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.flashcards;
const replySchema = z.union([
  z.object({ deckId: z.uuid() }),
  z.object({ error: z.object({ message: z.string() }) }),
]);

/** Botão "Gerar novo baralho" que abre o formulário de tema (aberto se veio ?tema=). */
export function GenerateDeck({ prefill }: { prefill: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(Boolean(prefill));
  const [topic, setTopic] = useState(prefill);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = topic.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orbe/flashcards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: value }),
      });
      const reply = replySchema.safeParse(await res.json().catch(() => null));
      if (reply.success && "deckId" in reply.data) {
        setOpen(false);
        setTopic("");
        router.push(`/flashcards?d=${reply.data.deckId}`);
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
        className="inline-flex min-h-11 items-center gap-2 rounded-pill bg-text px-5 text-sm font-semibold text-bg hover:brightness-110"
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
      className="flex w-full flex-col gap-2 rounded-2xl border border-border bg-panel p-4 sm:w-auto sm:min-w-[420px]"
    >
      <label htmlFor={inputId} className="text-sm font-semibold">
        {t.topicLabel}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={inputId}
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
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 shrink-0 rounded-pill bg-text px-5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {t.create}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="min-h-11 shrink-0 rounded-pill border border-border px-4 text-sm text-muted hover:border-border-strong"
        >
          {t.cancel}
        </button>
      </div>
      <p aria-live="polite" className="text-[13px] text-muted">
        {busy ? t.creating : ""}
      </p>
      {error && <FormAlert>{error}</FormAlert>}
    </form>
  );
}
