import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicEnv } from "./env";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a sessão do aluno (cookies), então a RLS se aplica.
 */
export async function createClient() {
  // cookies() primeiro: no build, a pré-renderização para aqui (conteúdo por requisição).
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabasePublicEnv();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Chamado de um Server Component (não pode gravar cookies).
          // Sem problema: o proxy.ts renova a sessão em toda requisição.
        }
      },
    },
  });
}
