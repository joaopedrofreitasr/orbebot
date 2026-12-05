import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

type PillProps = Omit<ComponentPropsWithoutRef<"button">, "aria-pressed"> & {
  /** Selecionado: fundo claro (`primary-bg`). Exposto como aria-pressed. */
  selected?: boolean;
};

const base =
  "inline-flex min-h-11 items-center gap-2 rounded-pill border px-[18px] text-sm transition-[background-color,border-color,color]";

/** Pill / Chip clicável (filtros, alternâncias). */
export function Pill({ selected = false, className, type = "button", ...props }: PillProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        base,
        "disabled:cursor-not-allowed disabled:opacity-50",
        selected
          ? "border-primary-bg bg-primary-bg font-semibold text-primary-fg"
          : "border-border bg-panel text-text-soft hover:border-border-strong hover:text-text",
        className,
      )}
      {...props}
    />
  );
}

/** Chip só informativo (etiquetas como "Revisado", "Ao vivo"). Não é interativo. */
export function Chip({ className, ...props }: ComponentPropsWithoutRef<"span">) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 rounded-pill border border-border bg-panel px-3 py-1 text-xs text-text-soft",
        className,
      )}
      {...props}
    />
  );
}
