import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { CONSENT_VERSION } from "@/lib/auth/consent";

/** Moldura das páginas de Termos e Privacidade. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card size="lg" as="article" className="w-full max-w-2xl">
      <h1 className="text-[28px] font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-[13px] text-muted">Versão {CONSENT_VERSION}</p>
      <p className="mt-4 rounded-field border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
        <span className="font-semibold">Rascunho:</span> este texto ainda será revisado
        juridicamente antes do lançamento.
      </p>
      <div className="mt-6 flex flex-col gap-4 text-[15px] leading-relaxed text-text-soft [&_h2]:mt-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-text [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </Card>
  );
}
