import { z } from "zod";

// Variáveis públicas do Supabase (podem ir para o navegador).
// A SUPABASE_SERVICE_ROLE_KEY NUNCA passa por aqui: ela fica em lib/supabase/admin.ts (só servidor).
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
});

/**
 * Chave pública: o nome clássico (anon) ou o novo (publishable), que a
 * integração Supabase ↔ Vercel pode criar no lugar do antigo.
 */
function publicKey(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

export type SupabasePublicEnv = { url: string; anonKey: string };

export function getSupabasePublicEnv(): SupabasePublicEnv {
  // Leitura explícita: o Next só embute no cliente variáveis NEXT_PUBLIC_ citadas literalmente.
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: publicKey(),
  });
  if (!parsed.success) {
    throw new Error(
      "Supabase não configurado: preencha NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY no .env.local (veja .env.example).",
    );
  }
  return {
    url: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

/** Nomes das variáveis públicas do Supabase que faltam (para a mensagem de configuração). */
export function missingSupabasePublicEnv(): string[] {
  const missing: string[] = [];
  if (!z.url().safeParse(process.env.NEXT_PUBLIC_SUPABASE_URL).success) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!z.string().min(20).safeParse(publicKey()).success) {
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  return missing;
}
