import type { Metadata } from "next";
import { Suspense } from "react";
import { StudyTimer } from "@/components/progress/study-timer";
import { RotateGate } from "@/components/ui/rotate-gate";
import {
  getCatalogLesson,
  listCatalog,
  matchCatalogTitle,
  orbeLineClips,
} from "@/lib/catalog/server";
import { messages } from "@/lib/i18n/pt-BR";
import { AulaClient } from "./aula-client";

export const metadata: Metadata = { title: `${messages.lesson.live} · Orbe` };

/**
 * Aula com o Orbe. Sem parâmetros: o aluno entra na aula e pede o tema (vira
 * uma aula pronta do catálogo).
 * `?aula=<slug>` toca uma aula pronta; `?tema=` abre direto numa aula por texto
 * (usado pelo "Ver na lousa" do chat) — se o tema estiver no catálogo, a pronta.
 */
export default function AulaPage({ searchParams }: PageProps<"/aula">) {
  return (
    <RotateGate>
      <StudyTimer kind="lesson" />
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <AulaWithTopic searchParams={searchParams} />
      </Suspense>
    </RotateGate>
  );
}

async function AulaWithTopic({
  searchParams,
}: {
  searchParams: PageProps<"/aula">["searchParams"];
}) {
  const { tema, aula } = await searchParams;
  const topic = typeof tema === "string" ? tema.trim().slice(0, 200) : "";
  const catalog = await listCatalog();
  // Tema digitado que tem aula pronta: toca a gravada (mais rápida e sem custo).
  const slug = typeof aula === "string" ? aula : topic ? matchCatalogTitle(topic, catalog) : null;
  const recorded = slug ? await getCatalogLesson(slug) : null;
  return (
    <AulaClient
      key={recorded?.slug ?? (topic || "inicio")}
      initialTopic={topic.length >= 3 ? topic : null}
      catalog={catalog}
      recorded={recorded}
      lineClips={orbeLineClips()}
    />
  );
}
