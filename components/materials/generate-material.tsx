"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { z } from "zod";
import { FormAlert, inputClass } from "@/components/forms/field";
import { Mascot } from "@/components/ui/mascot";
import { messages } from "@/lib/i18n/pt-BR";
import {
  LEARNING_STYLES,
  MATERIAL_KINDS,
  type LearningStyle,
  type MaterialKind,
} from "@/lib/materials/schema";
import { cn } from "@/lib/utils";

const t = messages.materials;
const replySchema = z.union([
  z.object({ materialId: z.uuid() }),
  z.object({ error: z.object({ message: z.string() }) }),
]);

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled: boolean;
}) {
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-2 text-[13px] font-semibold text-text">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center rounded-pill border px-4 text-[13px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-text",
              value === o.value
                ? "border-text bg-text font-semibold text-bg"
                : "border-border text-text-soft hover:border-border-strong",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Painel "Gerar material": tema, formato e jeito de explicar. */
export function GenerateMaterial({ prefill }: { prefill: string }) {
  const router = useRouter();
  const [topic, setTopic] = useState(prefill);
  const [kind, setKind] = useState<MaterialKind>("summary");
  const [style, setStyle] = useState<LearningStyle>("step_by_step");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topicId = useId();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = topic.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/orbe/materials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic: value, kind, style }),
      });
      const reply = replySchema.safeParse(await res.json().catch(() => null));
      if (reply.success && "materialId" in reply.data) {
        router.push(`/materiais?m=${reply.data.materialId}`);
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

  return (
    <form
      id="gerar"
      onSubmit={onSubmit}
      aria-busy={busy}
      className="flex flex-col gap-4 rounded-[20px] border border-border bg-panel p-5"
    >
      <div className="flex items-center gap-3">
        <Mascot size={44} />
        <h2 className="text-[17px] font-semibold">{t.generateTitle}</h2>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={topicId} className="text-[13px] font-semibold">
          {t.topicLabel}
        </label>
        <input
          id={topicId}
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
      <Choice
        label={t.formatLabel}
        value={kind}
        onChange={setKind}
        disabled={busy}
        options={MATERIAL_KINDS.map((k) => ({ value: k, label: t.kinds[k] }))}
      />
      <Choice
        label={t.styleLabel}
        value={style}
        onChange={setStyle}
        disabled={busy}
        options={LEARNING_STYLES.map((s) => ({ value: s, label: t.styles[s] }))}
      />
      <p className="text-[12px] leading-relaxed text-muted">{t.note}</p>
      <button
        type="submit"
        disabled={busy}
        className="min-h-12 rounded-pill bg-text px-5 text-sm font-semibold text-bg disabled:opacity-60"
      >
        {t.generate}
      </button>
      <p aria-live="polite" className="text-[13px] text-muted">
        {busy ? t.generating : ""}
      </p>
      {error && <FormAlert>{error}</FormAlert>}
    </form>
  );
}
