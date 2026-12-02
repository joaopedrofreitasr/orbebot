import { BottomNav } from "@/components/ui/bottom-nav";
import { SideNav, type NavStudent } from "@/components/ui/side-nav";
import { messages } from "@/lib/i18n/pt-BR";

// TODO(item 2 do PROMPTS.md): exigir login aqui e ler aluno/contador do Supabase.
// Por enquanto são valores de exemplo, sem dados reais.
const placeholderStudent: NavStudent = { name: "Aluno Orbe", detail: "Ensino Médio" };
const placeholderFlashcardsDue = 18;

/** Layout da área logada: menu lateral (≥ 768 px) ou barra inferior (celular). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-pill bg-primary-bg px-4 py-2 text-sm font-semibold text-primary-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {messages.app.skipToContent}
      </a>

      <SideNav
        flashcardsDue={placeholderFlashcardsDue}
        student={placeholderStudent}
        className="sticky top-0 hidden h-dvh shrink-0 overflow-y-auto md:flex"
      />

      <main
        id="conteudo"
        tabIndex={-1}
        className="min-w-0 flex-1 px-5 pt-6 pb-24 outline-none md:px-8 md:py-7"
      >
        {children}
      </main>

      <BottomNav
        flashcardsDue={placeholderFlashcardsDue}
        className="fixed inset-x-0 bottom-0 z-40 md:hidden"
      />
    </div>
  );
}
