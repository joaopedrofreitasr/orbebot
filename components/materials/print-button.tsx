"use client";

import { Printer } from "lucide-react";
import { messages } from "@/lib/i18n/pt-BR";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-[13px] hover:border-border-strong print:hidden"
    >
      <Printer className="size-4" aria-hidden="true" />
      {messages.materials.print}
    </button>
  );
}
