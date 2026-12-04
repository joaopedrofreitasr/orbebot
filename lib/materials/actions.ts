"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Apaga um material do aluno (RLS: só o dono apaga). */
export async function deleteMaterial(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get("id"));
  if (id.success) {
    const supabase = await createClient();
    await supabase.from("materials").delete().eq("id", id.data);
  }
  redirect("/materiais");
}
