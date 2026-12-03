import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "min-h-11 w-full rounded-field border border-border bg-panel-2 px-4 text-[15px] text-text placeholder:text-faint hover:border-border-strong aria-invalid:border-danger";

/** Mensagem de erro de campo: cor + ícone de texto, nunca só a cor. */
export function FieldError({ id, children }: { id: string; children?: ReactNode }) {
  if (!children) return null;
  return (
    <p id={id} className="text-[13px] text-danger">
      <span aria-hidden="true">⚠ </span>
      {children}
    </p>
  );
}

export function FormAlert({ className, ...props }: ComponentPropsWithoutRef<"p">) {
  return (
    <p
      role="alert"
      className={cn(
        "rounded-field border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-text",
        className,
      )}
      {...props}
    />
  );
}
