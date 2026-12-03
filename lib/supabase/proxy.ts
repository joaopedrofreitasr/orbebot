import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "@/lib/auth/paths";
import { getSupabasePublicEnv } from "./env";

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
