import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Mascot } from "@/components/ui/mascot";
import { messages } from "@/lib/i18n/pt-BR";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar · Orbe" };

const t = messages.auth;

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Card
      size="lg"
      as="section"
      className="flex w-full max-w-md flex-col items-center gap-5 text-center"
    >
      <Mascot size={120} alt="" priority />
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight">{t.loginTitle}</h1>
        <p className="mt-1 text-sm text-muted">{t.loginSubtitle}</p>
      </div>
      <Suspense fallback={<div className="h-[360px] w-full" />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function LoginFormWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const linkError = params.erro === "link";
  const initialMode = params.criar !== undefined ? "signup" : "login";
  return <LoginForm next={next} linkError={linkError} initialMode={initialMode} />;
}
