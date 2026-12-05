import Link from "next/link";
import { OrbeLogoIcon } from "@/components/ui/orbe-logo";
import { messages } from "@/lib/i18n/pt-BR";

/** Layout das telas sem menu (login, boas-vindas, termos). */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="px-6 py-5">
        <Link href="/" className="inline-flex items-center gap-3 rounded-field text-text">
          <OrbeLogoIcon />
          <span className="text-2xl font-semibold tracking-tight">{messages.app.name}</span>
        </Link>
      </header>
      <main
        id="conteudo"
        className="flex flex-1 items-start justify-center px-5 pt-6 pb-16 sm:pt-12"
      >
        {children}
      </main>
    </div>
  );
}
