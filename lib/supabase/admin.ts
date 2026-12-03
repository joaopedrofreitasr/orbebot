import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getSupabasePublicEnv } from "./env";

/** Falta configuração do ambiente (variável não preenchida). */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/**
 * Cliente com a service role: ignora a RLS. Use SÓ no servidor e só para o
 * que o aluno não pode fazer sozinho (gravar aulas verificadas e uso de IA).
 * A chave nunca vai para o navegador (sem NEXT_PUBLIC_, e "server-only").
 */
export function createAdminClient() {
  const { url } = getSupabasePublicEnv();
  const key = z
    .string()
    .min(20)
    .safeParse(
      // Nome clássico (service_role) ou o novo (secret), criado pela integração com o Vercel.
      process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY,
    );
  if (!key.success) {
    throw new ConfigError(
      "Supabase não configurado: preencha SUPABASE_SERVICE_ROLE_KEY (só no servidor).",
    );
  }
  return createClient(url, key.data, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
