import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/legal-page";

export const metadata: Metadata = { title: "Aviso de privacidade · Orbe" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Aviso de privacidade">
      <p>
        Seguimos a Lei Geral de Proteção de Dados (LGPD) e coletamos o mínimo possível, com atenção
        especial por se tratar de adolescentes.
      </p>
      <h2>O que guardamos</h2>
      <ul>
        <li>Seu e-mail, só para você entrar com o link de acesso.</li>
        <li>O nome ou apelido que você escolher e o seu ano escolar.</li>
        <li>O que você estuda no Orbe: aulas, conversas, flashcards, questões e progresso.</li>
        <li>A data em que você aceitou estes documentos.</li>
      </ul>
      <h2>Para que usamos</h2>
      <p>
        Para o Orbe explicar no seu nível, lembrar do que você já estudou e mostrar seu progresso.
        Nada é vendido nem mostrado para outros alunos.
      </p>
      <h2>Inteligência artificial</h2>
      <p>
        Para gerar explicações, enviamos à Anthropic (empresa que fornece a IA) apenas o necessário:
        seu ano, o tema e a sua pergunta. Não enviamos seu e-mail nem seu nome.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Você (e seu responsável, se tiver menos de 18 anos) pode pedir acesso, correção ou exclusão
        dos seus dados a qualquer momento.
      </p>
    </LegalPage>
  );
}
