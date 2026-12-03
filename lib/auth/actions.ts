"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CONSENT_VERSION, REQUIRED_CONSENTS } from "@/lib/auth/consent";
import { safeNextPath } from "@/lib/auth/paths";
import { fieldErrors, loginSchema, onboardingSchema } from "@/lib/auth/schemas";
import { messages } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";

const t = messages.auth.errors;

export type LoginState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email: string };

/** Envia o link mágico. Não revela se o e-mail já tem conta. */
export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    next: formData.get("next") ?? undefined,
  });
  const typedEmail = String(formData.get("email") ?? "").slice(0, 254);
  if (!parsed.success) return { status: "error", message: t.emailInvalid, email: typedEmail };

  const origin = await siteOrigin();
  const next = safeNextPath(parsed.data.next);
  const redirectTo = new URL("/auth/confirm", origin);
  redirectTo.searchParams.set("next", next);

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: parsed.data.email,
      options: { emailRedirectTo: redirectTo.toString(), shouldCreateUser: true },
    });
    if (error) {
      // Nunca logar o e-mail (dado pessoal).
      console.error("[auth] signInWithOtp falhou:", error.status, error.code);
      return {
        status: "error",
        message: error.status === 429 ? t.rateLimited : t.sendFailed,
        email: typedEmail,
      };
    }
  } catch (err) {
    console.error("[auth] Supabase indisponível:", err instanceof Error ? err.message : "erro");
    return { status: "error", message: t.sendFailed, email: typedEmail };
  }

  return { status: "sent", email: parsed.data.email };
}

export type OnboardingValues = {
  displayName: string;
  grade: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
};

export type OnboardingState =
  | { status: "idle" }
  | { status: "error"; errors: Record<string, string>; values: OnboardingValues };

/** Salva apelido e ano e registra os aceites da versão atual. */
export async function completeOnboarding(
  _prev: OnboardingState,
  formData: FormData,
): Promise<OnboardingState> {
  const parsed = onboardingSchema.safeParse({
    displayName: formData.get("displayName"),
    grade: formData.get("grade"),
    acceptTerms: formData.get("acceptTerms"),
    acceptPrivacy: formData.get("acceptPrivacy"),
  });
  // Devolvidos no erro: o React limpa o formulário após cada envio.
  const values: OnboardingValues = {
    displayName: String(formData.get("displayName") ?? "").slice(0, 60),
    grade: String(formData.get("grade") ?? ""),
    acceptTerms: formData.get("acceptTerms") === "on",
    acceptPrivacy: formData.get("acceptPrivacy") === "on",
  };
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) redirect("/login");

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ display_name: parsed.data.displayName, grade: parsed.data.grade })
    .eq("id", userId);

  // ignoreDuplicates: aceitar de novo a mesma versão não é erro.
  const { error: consentError } = await supabase.from("consents").upsert(
    REQUIRED_CONSENTS.map((kind) => ({ kind, version: CONSENT_VERSION })),
    { onConflict: "user_id,kind,version", ignoreDuplicates: true },
  );

  if (profileError || consentError) {
    console.error("[onboarding] falha ao salvar:", profileError?.code, consentError?.code);
    return { status: "error", errors: { form: t.saveFailed }, values };
  }

  redirect("/");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

/** Origem do site para montar o link do e-mail. */
async function siteOrigin(): Promise<string> {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv;
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
