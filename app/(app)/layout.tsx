import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BottomNav } from "@/components/ui/bottom-nav";
import { SideNav } from "@/components/ui/side-nav";
import { countDueCards, requireStudent } from "@/lib/auth/session";
import { messages } from "@/lib/i18n/pt-BR";

/**
 * Layout da área logada: menu lateral (≥ 768 px) ou barra inferior (celular).
 * O proxy.ts já barra quem não tem sessão; aqui exigimos perfil e termos aceitos.
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}

async function AuthedShell({ children }: { children: React.ReactNode }) {
  const student = await requireStudent();
  if (!student.onboarded) redirect("/boas-vindas");

  const flashcardsDue = await countDueCards();
  const navStudent = {
    name: student.displayName ?? "",
    detail: student.grade ? messages.auth.gradeDetail(student.grade) : "",
  };

  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pill bg-primary-bg px-4 py-2 text-sm font-semibold text-primary-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {messages.app.skipToContent}
      </a>

      {/* Na aula ao vivo (data-call="live" no <html>) o menu desliza para fora e a lousa cresce. */}
      <div className="sticky top-0 hidden h-dvh w-[248px] shrink-0 overflow-hidden transition-[width,opacity,visibility] duration-500 ease-out in-data-[call=live]:invisible in-data-[call=live]:w-0 in-data-[call=live]:opacity-0 motion-reduce:transition-none md:block land:in-data-[page=aula]:hidden">
        <SideNav
          flashcardsDue={flashcardsDue}
          student={navStudent}
          className="h-dvh overflow-y-auto transition-transform duration-500 ease-out in-data-[call=live]:-translate-x-full motion-reduce:transition-none"
        />
      </div>

      <main
        id="conteudo"
        tabIndex={-1}
        className="min-w-0 flex-1 px-5 pt-6 pb-24 outline-none md:px-8 md:py-7 land:in-data-[page=aula]:px-3 land:in-data-[page=aula]:py-2"
      >
        {children}
      </main>

      <BottomNav
        flashcardsDue={flashcardsDue}
        className="fixed inset-x-0 bottom-0 z-40 transition-transform duration-500 ease-out in-data-[call=live]:invisible in-data-[call=live]:translate-y-full motion-reduce:transition-none md:hidden land:in-data-[page=aula]:hidden"
      />
    </div>
  );
}
