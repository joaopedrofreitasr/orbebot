import type { Metadata } from "next";
import { Suspense } from "react";
import { messages } from "@/lib/i18n/pt-BR";
import { isVoiceLabEnabled } from "@/lib/livekit/token";
import { AulaClient } from "./aula-client";

export const metadata: Metadata = { title: `${messages.lesson.live} · Orbe` };

/** Aula ao vivo. `?tema=` abre direto numa aula (usado pelo "Ver na lousa" do chat). */
export default function AulaPage({ searchParams }: PageProps<"/aula">) {
  return (
    <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
      <AulaWithTopic searchParams={searchParams} />
    </Suspense>
  );
}

async function AulaWithTopic({
  searchParams,
}: {
  searchParams: PageProps<"/aula">["searchParams"];
}) {
  const { tema } = await searchParams;
  const topic = typeof tema === "string" ? tema.trim().slice(0, 200) : "";
  return (
    <AulaClient initialTopic={topic.length >= 3 ? topic : null} voiceLab={isVoiceLabEnabled()} />
  );
}
