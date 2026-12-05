// Rotas acessíveis sem login.
const PUBLIC_PATHS = ["/login", "/auth", "/termos", "/privacidade", "/lousa-demo"] as const;

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/**
 * Destino seguro depois do login: só caminhos internos ("/algo").
 * Bloqueia URLs absolutas e "//dominio" (open redirect).
 */
export function safeNextPath(next: unknown, fallback = "/"): string {
  if (typeof next !== "string" || next.length === 0 || next.length > 512) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  if (next === "/login" || next.startsWith("/login?") || next.startsWith("/auth/")) return fallback;
  return next;
}
