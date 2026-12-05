"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.rotate;

/**
 * Aula no celular: em pé, um aviso de tela cheia pede para virar o aparelho;
 * deitado, a aula aparece com o enquadramento do computador (variante `land:`).
 * Só CSS decide o que aparece; `data-page="aula"` no <html> esconde os menus.
 */
export function RotateGate({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.page = "aula";
    return () => {
      delete html.dataset.page;
    };
  }, []);

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vire-titulo"
        className="fixed inset-0 z-[60] hidden flex-col items-center justify-center gap-5 bg-bg px-8 text-center phone-portrait:flex"
      >
        <Smartphone
          aria-hidden="true"
          strokeWidth={1.5}
          className="size-20 text-text motion-safe:animate-[rotate-phone_2.4s_ease-in-out_infinite]"
        />
        <h1 id="vire-titulo" className="text-2xl font-semibold text-text">
          {t.title}
        </h1>
        <p className="max-w-[300px] text-[15px] leading-snug text-muted">{t.body}</p>
        <Link
          href="/"
          className="mt-2 inline-flex min-h-11 items-center rounded-pill border border-border px-5 text-sm text-text-soft hover:text-text"
        >
          {t.back}
        </Link>
      </div>
      <div className="phone-portrait:hidden">{children}</div>
    </>
  );
}
