import type { Metadata } from "next";
import { Play } from "lucide-react";
import { Card, CardItem } from "@/components/ui/card";
import { Mascot } from "@/components/ui/mascot";
import { Chip } from "@/components/ui/pill";
import { PrimaryButton } from "@/components/ui/primary-button";
import { Progress } from "@/components/ui/progress";
import { PillDemo } from "./pill-demo";

// Página TEMPORÁRIA de vitrine dos componentes base. Remover antes do lançamento.
export const metadata: Metadata = { title: "Design · Orbe", robots: { index: false } };

const colors = [
  ["bg", "bg-bg"],
  ["panel", "bg-panel"],
  ["panel-2", "bg-panel-2"],
  ["panel-3", "bg-panel-3"],
  ["border", "bg-border"],
  ["border-strong", "bg-border-strong"],
  ["text", "bg-text"],
  ["text-soft", "bg-text-soft"],
  ["muted", "bg-muted"],
  ["faint", "bg-faint"],
  ["success", "bg-success"],
  ["warning", "bg-warning"],
  ["danger", "bg-danger"],
] as const;

export default function DesignPage() {
  return (
    <div className="flex flex-col gap-[22px]">
      <header>
        <h1 className="text-[28px] font-semibold tracking-tight">Componentes</h1>
        <p className="mt-1 text-sm text-muted">Página temporária para conferir o design system.</p>
      </header>

      <Section title="Mascot">
        <div className="flex flex-wrap items-end gap-6">
          {[200, 120, 72, 40].map((size) => (
            <figure key={size} className="flex flex-col items-center gap-2">
              <Mascot size={size} priority={size === 200} />
              <figcaption className="text-xs text-muted">{size} px</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Card">
        <div className="grid gap-[22px] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card size="lg" as="article" className="flex items-center justify-between gap-5">
            <div className="flex min-w-0 flex-col gap-3.5">
              <Chip className="self-start">Continuar de onde parou</Chip>
              <h3 className="font-hand text-[44px] leading-none font-bold">Equação do 2º grau</h3>
              <p className="max-w-[34ch] text-[15px] text-text-soft">
                Cartão grande (raio 26 px) com título manuscrito e matemática{" "}
                <span className="font-math italic">x² − 5x + 6 = 0</span>.
              </p>
              <Progress value={68} label="Aula concluída" showLabel className="max-w-80" />
              <div className="mt-1 flex flex-wrap gap-2.5">
                <PrimaryButton href="/design">
                  <Play aria-hidden="true" className="size-4" /> Continuar aula
                </PrimaryButton>
              </div>
            </div>
            <Mascot size={150} alt="" className="hidden sm:block" />
          </Card>

          <Card as="section" className="flex flex-col gap-3">
            <h3 className="text-base font-semibold">Cartão padrão</h3>
            <CardItem>
              <span className="flex-1 text-sm">
                <span className="font-semibold">Item dentro do cartão</span>
                <span className="block text-[13px] text-muted">fundo panel-2</span>
              </span>
            </CardItem>
            <CardItem>
              <span className="text-sm">Outro item</span>
            </CardItem>
          </Card>
        </div>
      </Section>

      <Section title="Pill / Chip">
        <PillDemo />
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Chip>
            <span aria-hidden="true" className="size-2 rounded-full bg-success" /> Ao vivo
          </Chip>
          <Chip>Revisado</Chip>
        </div>
      </Section>

      <Section title="PrimaryButton">
        <div className="flex flex-wrap gap-2.5">
          <PrimaryButton>Explicar</PrimaryButton>
          <PrimaryButton href="/design">Como link</PrimaryButton>
          <PrimaryButton disabled>Desabilitado</PrimaryButton>
        </div>
      </Section>

      <Section title="Progress">
        <div className="flex max-w-md flex-col gap-4">
          <Progress value={0} label="Funções" showLabel />
          <Progress value={42} label="Equação do 1º grau" showLabel />
          <Progress value={100} label="Conjuntos" showLabel />
          <Progress value={7} max={10} label="Questões respondidas" />
        </div>
      </Section>

      <Section title="Tipografia">
        <div className="flex flex-col gap-2">
          <p className="text-[28px] font-semibold">Inter 600 · 28</p>
          <p className="text-[15px]">Inter 400 · 15 — texto da interface.</p>
          <p className="font-hand text-[52px] leading-none font-bold">Caveat · título da lousa</p>
          <p className="font-math text-[28px] italic">f(x) = ax² + bx + c</p>
        </div>
      </Section>

      <Section title="Cores">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {colors.map(([name, cls]) => (
            <li key={name} className="flex flex-col gap-1.5">
              <span className={`h-12 rounded-field border border-border-strong ${cls}`} />
              <span className="text-xs text-muted">{name}</span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}
