import type { Metadata } from "next";
import { LegalPage } from "@/components/ui/legal-page";

export const metadata: Metadata = { title: "Termos de uso · Orbe" };

export default function TermsPage() {
  return (
    <LegalPage title="Termos de uso">
      <p>
        O Orbe é um professor de matemática com inteligência artificial para alunos do ensino médio.
        Cada aluno tem o próprio Orbe: aulas, conversas e exercícios são só seus.
      </p>
      <h2>Uso para estudo</h2>
      <ul>
        <li>Use o Orbe para aprender matemática. Assuntos fora de estudo serão redirecionados.</li>
        <li>Não compartilhe sua conta nem dados pessoais nas conversas.</li>
        <li>Respeite os limites diários de uso, que mantêm o serviço gratuito e estável.</li>
      </ul>
      <h2>A IA pode errar</h2>
      <p>
        O Orbe confere as contas antes de mostrar, mas pode errar. Em caso de dúvida, confira com
        seu professor ou material didático.
      </p>
      <h2>Bem-estar</h2>
      <p>
        Se algo estiver difícil para você além da matemática, converse com um adulto de confiança.
        Em emergência, ligue 188 (CVV) ou 192 (SAMU).
      </p>
      <h2>Encerrar a conta</h2>
      <p>Você pode pedir a exclusão da conta e de todos os seus dados a qualquer momento.</p>
    </LegalPage>
  );
}
