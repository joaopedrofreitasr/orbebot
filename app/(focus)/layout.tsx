import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStudent } from "@/lib/auth/session";
import { messages } from "@/lib/i18n/pt-BR";

/**
 * Área logada em tela cheia (sem o menu lateral), como a Aula ao vivo.
 * Mesmas regras do layout (app): sessão, perfil e termos aceitos.
 */
export default function FocusLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <FocusShell>{children}</FocusShell>
    </Suspense>
  );
}

async function FocusShell({ children }: { children: React.ReactNode }) {
  const student = await requireStudent();
  if (!student.onboarded) redirect("/boas-vindas");
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pill bg-primary-bg px-4 py-2 text-sm font-semibold text-primary-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {messages.app.skipToContent}
      </a>
      {children}
    </>
  );
}
