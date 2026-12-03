import type { Metadata } from "next";
import Link from "next/link";
import { OrbeLogoIcon } from "@/components/ui/orbe-logo";
import { messages } from "@/lib/i18n/pt-BR";
import { LousaDemo } from "./lousa-demo";

export const metadata: Metadata = {
  title: `${messages.whiteboard.demoTitle} · Orbe`,
  robots: { index: false, follow: false },
};

/** Demonstração pública do motor da lousa (sem login, sem IA). */
export default function LousaDemoPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1280px] flex-col gap-6 px-4 py-5 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <Link href="/" className="inline-flex items-center gap-3 rounded-field text-text">
          <OrbeLogoIcon />
          <span className="text-2xl font-semibold tracking-tight">{messages.app.name}</span>
        </Link>
        <div>
          <h1 className="text-[17px] font-semibold text-text">{messages.whiteboard.demoTitle}</h1>
          <p className="text-[13px] text-muted">{messages.whiteboard.demoSubtitle}</p>
        </div>
      </header>
      <main id="conteudo">
        <LousaDemo />
      </main>
    </div>
  );
}
