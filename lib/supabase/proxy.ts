import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/auth/paths";
import { getSupabasePublicEnv, missingSupabasePublicEnv } from "./env";

/**
 * Renova a sessão do Supabase a cada requisição e protege a área logada.
 * Sem sessão em rota privada -> /login?next=<rota>.
 */
export async function updateSession(request: NextRequest) {
  // Sem Supabase configurado (ex.: preview sem variáveis), as rotas públicas
  // continuam abrindo; as privadas falham com a mensagem de configuração.
  let env: ReturnType<typeof getSupabasePublicEnv>;
  try {
    env = getSupabasePublicEnv();
  } catch (err) {
    if (isPublicPath(request.nextUrl.pathname)) return NextResponse.next({ request });
    if (err instanceof Error) return notConfigured(request);
    throw err;
  }
  const { url, anonKey } = env;
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Não coloque código entre createServerClient e getClaims (recomendação do @supabase/ssr).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  // Rotas de API respondem 401 em JSON elas mesmas (sem redirecionar para a tela de login).
  if (!signedIn && !isPublicPath(pathname) && !pathname.startsWith("/api/")) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return copyCookies(response, NextResponse.redirect(loginUrl));
  }

  if (signedIn && pathname === "/login") {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return copyCookies(response, NextResponse.redirect(homeUrl));
  }

  return response;
}

function copyCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) to.cookies.set(cookie);
  return to;
}

/**
 * Supabase sem configurar: em vez de um "Internal Server Error" seco, diz
 * quais variáveis faltam (só os nomes, nunca valores). API responde em JSON.
 */
function notConfigured(request: NextRequest): NextResponse {
  const missing = missingSupabasePublicEnv();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json(
      {
        error: {
          code: "not_configured",
          message: "O Supabase não está configurado neste ambiente.",
        },
      },
      { status: 503 },
    );
  }
  const items = missing.map((name) => `<li><code>${name}</code></li>`).join("");
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Orbe: configuração pendente</title></head>
<body style="background:#09090a;color:#f4f4f5;font-family:system-ui,sans-serif;max-width:640px;margin:64px auto;padding:0 20px;line-height:1.5">
<h1 style="font-size:22px">O Supabase ainda não está configurado neste ambiente</h1>
<p>Faltam estas variáveis de ambiente:</p><ul>${items}</ul>
<p>No Vercel: projeto → Settings → Environment Variables. Preencha também <code>SUPABASE_SERVICE_ROLE_KEY</code>, <code>ANTHROPIC_API_KEY</code> e <code>NEXT_PUBLIC_SITE_URL</code>, depois faça um Redeploy. Veja <code>docs/SUPABASE.md</code>.</p>
</body></html>`;
  return new NextResponse(html, {
    status: 503,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}
