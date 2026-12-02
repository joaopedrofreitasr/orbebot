import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Mascot } from "@/components/ui/mascot";
import { requireStudent } from "@/lib/auth/session";
import { messages } from "@/lib/i18n/pt-BR";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Boas-vindas · Orbe" };

const t = messages.auth;

export default function OnboardingPage() {
  return (
    <Card size="lg" as="section" className="flex w-full max-w-lg flex-col gap-5">
      <div className="flex items-center gap-4">
        <Mascot size={72} alt="" priority />
        <div>
          <h1 className="text-[28px] font-semibold tracking-tight">{t.onboardingTitle}</h1>
          <p className="mt-1 text-sm text-muted">{t.onboardingSubtitle}</p>
        </div>
      </div>
      <Suspense fallback={<div className="h-96" />}>
        <OnboardingLoader />
      </Suspense>
    </Card>
  );
}

async function OnboardingLoader() {
  const student = await requireStudent();
  if (student.onboarded) redirect("/");
  return <OnboardingForm defaultName={student.displayName ?? ""} defaultGrade={student.grade} />;
}
