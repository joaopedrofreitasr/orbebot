import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { matchCatalogTitle } = await import("./server");

describe("matchCatalogTitle", () => {
  const items = [
    { slug: "equacao-2-grau", title: "Equação do 2º grau" },
    { slug: "pitagoras", title: "Teorema de Pitágoras" },
  ];
  it("acha o tema ignorando acento, maiúsculas e pontuação", () => {
    expect(matchCatalogTitle("equacao do 2º grau", items)).toBe("equacao-2-grau");
    expect(matchCatalogTitle("Teorema de Pitágoras!", items)).toBe("pitagoras");
  });
  it("acha o título dentro de um pedido maior", () => {
    expect(matchCatalogTitle("quero uma aula de equação do 2º grau", items)).toBe("equacao-2-grau");
  });
  it("não acha tema diferente", () => {
    expect(matchCatalogTitle("Função afim", items)).toBeNull();
  });
});
