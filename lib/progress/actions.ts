"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { STUDY_KINDS } from "./study-kinds";

const input = z.strictObject({
  id: z.uuid().nullable(),
  kind: z.enum(STUDY_KINDS),
  // Uma sessão vai até 4 h (o banco aceita até 24 h).
  seconds: z
    .number()
    .int()
    .min(1)
    .max(4 * 3600),
});

/**
 * Grava o tempo ativo de uma sessão de estudo. Sem id, cria a sessão e devolve
 * o id; com id, atualiza a duração total. RLS: só a sessão do próprio aluno.
 */
export async function saveStudyTime(
  id: string | null,
  kind: string,
  seconds: number,
): Promise<{ id: string | null }> {
  const parsed = input.safeParse({ id, kind, seconds });
  if (!parsed.success) return { id: null };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims?.sub) return { id: null };

  if (parsed.data.id) {
    const { error } = await supabase
      .from("study_sessions")
      .update({ duration_seconds: parsed.data.seconds, ended_at: new Date().toISOString() })
      .eq("id", parsed.data.id);
    return { id: error ? null : parsed.data.id };
  }
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({
      kind: parsed.data.kind,
      duration_seconds: parsed.data.seconds,
      ended_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) return { id: null };
  const row = z.object({ id: z.uuid() }).safeParse(data);
  return { id: row.success ? row.data.id : null };
}
