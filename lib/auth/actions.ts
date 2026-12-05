"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { CONSENT_VERSION, REQUIRED_CONSENTS } from "@/lib/auth/consent";
import { safeNextPath } from "@/lib/auth/paths";
import { credentialsSchema, fieldErrors, onboardingSchema } from "@/lib/auth/schemas";
import { messages } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";

const t = messages.auth.errors;

export type AuthMode = "login" | "signup";

export type LoginState =
  | { status: "idle" }
  | { status: "confirm"; email: string }
  | {
      status: "error";
      mode: AuthMode;
      email: string;
      message: string;
      field?: "email" | "password";
    };

/** Traduz o erro do Supabase Auth para uma mensagem amigável (sem expor detalhes). */
function authErrorMessage(code: string | undefined, status: number | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return t.wrongCredentials;
    case "user_already_exists":
    case "email_exists":
      return t.alreadyExists;
    case "weak_password":
      return t.weakPassword;
    case "email_not_confirmed":
      return t.emailNotConfirmed;
    case "email_address_invalid":
      return t.emailInvalid;
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return t.rateLimited;
  }
  return status === 429 ? t.rateLimited : t.sendFailed;
}

/** Entra ou cria a conta com e-mail e senha. Sucesso: vai direto para o app. */
export async function authenticate(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const mode: AuthMode = formData.get("mode") === "signup" ? "signup" : "login";
  const typedEmail = String(formData.get("email") ?? "").slice(0, 254);
  const parsed = credentialsSchema.safeParse({
    mode,
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0] === "password" ? "password" : "email";
    return {
      status: "error",
      mode,
      email: typedEmail,
      field,
      message: issue?.message ?? t.sendFailed,
    };
  }
  const { email, password } = parsed.data;
  const next = safeNextPath(parsed.data.next);

  let needsConfirmation = false;
  try {
    const supabase = await createClient();
    if (mode === "signup") {
      const redirectTo = new URL("/auth/confirm", await siteOrigin());
      redirectTo.searchParams.set("next", next);
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectTo.toString() },
      });
      if (error) {
        // Nunca logar o e-mail nem a senha.
        console.error("[auth] signUp falhou:", error.status, error.code);
        return {
          status: "error",
          mode,
          email: typedEmail,
          message: authErrorMessage(error.code, error.status),
        };
      }
      // Sem sessão = o projeto exige confirmação por e-mail. Sem identidades = e-mail já usado.
      if (!data.session) {
        if (data.user && data.user.identities?.length === 0) {
          return { status: "error", mode, email: typedEmail, message: t.alreadyExists };
        }
        needsConfirmation = true;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        console.error("[auth] signIn falhou:", error.status, error.code);
        return {
          status: "error",
          mode,
          email: typedEmail,
          field: error.code === "invalid_credentials" ? "password" : undefined,
          message: authErrorMessage(error.code, error.status),
        };
      }
    }
  } catch (err) {
    console.error("[auth] Supabase indisponível:", err instanceof Error ? err.name : "erro");
    return { status: "error", mode, email: typedEmail, message: t.sendFailed };
  }

  if (needsConfirmation) return { status: "confirm", email };
  // Fora do try: redirect() funciona lançando uma exceção especial.
  redirect(next);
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

/** Origem do site para montar o link do e-mail de confirmação (se estiver ligado). */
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
