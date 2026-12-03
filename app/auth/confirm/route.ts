import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

// Aceita os dois formatos de link do Supabase:
//  - token_hash + type (template de e-mail recomendado para SSR);
//  - code (fluxo PKCE, template padrão).
const querySchema = z.object({
  token_hash: z.string().min(8).max(512).optional(),
  type: z.enum(["magiclink", "email", "signup", "invite"]).optional(),
  code: z.string().min(8).max(512).optional(),
  next: z.string().optional(),
});

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const parsed = querySchema.safeParse(Object.fromEntries(searchParams));
  const failUrl = new URL("/login?erro=link", origin);
  if (!parsed.success) return NextResponse.redirect(failUrl);

  const { token_hash, type, code } = parsed.data;
  const next = safeNextPath(parsed.data.next);
  const supabase = await createClient();

  let ok = false;
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash, type: type as EmailOtpType });
    ok = !error;
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  }

  return NextResponse.redirect(ok ? new URL(next, origin) : failUrl);
}
