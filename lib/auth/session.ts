import "server-only";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hasCurrentConsents } from "@/lib/auth/consent";
import { createClient } from "@/lib/supabase/server";

const profileRow = z.object({
  id: z.uuid(),
  display_name: z.string().nullable(),
  grade: z.number().int().nullable(),
});

const consentRows = z.array(z.object({ kind: z.string(), version: z.string() }));

export type StudentSession = {
  userId: string;
  displayName: string | null;
  grade: number | null;
  /** Perfil completo e termos da versão atual aceitos. */
  onboarded: boolean;
};

/** Aluno logado (ou redireciona para /login). Lê só dados do próprio aluno (RLS). */
export async function requireStudent(): Promise<StudentSession> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const [profileRes, consentRes] = await Promise.all([
    supabase.from("profiles").select("id, display_name, grade").eq("id", userId).maybeSingle(),
    supabase.from("consents").select("kind, version").eq("user_id", userId),
  ]);

  const profile = profileRow.safeParse(profileRes.data);
  const consents = consentRows.safeParse(consentRes.data ?? []);
  if (!profile.success) {
    // Sem perfil = gatilho do banco não rodou ou a migração não foi aplicada.
    throw new Error("Perfil do aluno não encontrado. Confira se as migrações foram aplicadas.");
  }

  const { display_name, grade } = profile.data;
  return {
    userId,
    displayName: display_name,
    grade,
    onboarded:
      Boolean(display_name) &&
      grade !== null &&
      consents.success &&
      hasCurrentConsents(consents.data),
  };
}

/** Cartões vencidos para hoje (contador do menu). */
export async function countDueCards(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("card_states")
    .select("card_id", { count: "exact", head: true })
    .lte("due_at", new Date().toISOString());
  return count ?? 0;
}
