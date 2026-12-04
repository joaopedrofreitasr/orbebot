import { afterEach, describe, expect, it, vi } from "vitest";
import { generateLessonPack } from "./generate-pack";

const ID = "00000000-0000-4000-8000-000000000001";

function mockFetch(replies: Record<string, unknown>) {
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    const body = replies[url];
    if (body instanceof Error) throw body;
    return { json: async () => body, init } as unknown as Response;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("generateLessonPack", () => {
  it("pede flashcards, questões e resumo do tema da aula", async () => {
    const fn = mockFetch({
      "/api/orbe/flashcards": { deckId: ID },
      "/api/orbe/questions": { setId: ID },
      "/api/orbe/materials": { materialId: ID },
    });
    const pack = await generateLessonPack("  Logaritmo natural  ");
    expect(pack).toEqual({
      ok: true,
      deckId: ID,
      cards: 0,
      setId: ID,
      questions: 0,
      materialId: ID,
    });
    const bodies = fn.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
    expect(bodies).toContainEqual({ topic: "Logaritmo natural" });
    expect(bodies).toContainEqual({ topic: "Logaritmo natural", level: "medium" });
    expect(bodies).toContainEqual({
      topic: "Logaritmo natural",
      kind: "summary",
      style: "step_by_step",
    });
  });

  it("entrega o que saiu quando uma parte falha", async () => {
    mockFetch({
      "/api/orbe/flashcards": { error: { code: "limit_reached", message: "x" } },
      "/api/orbe/questions": new Error("rede"),
      "/api/orbe/materials": { materialId: ID },
    });
    const pack = await generateLessonPack("Logaritmo");
    expect(pack).toMatchObject({ ok: true, deckId: null, setId: null, materialId: ID });
  });

  it("falha se nada sair", async () => {
    mockFetch({});
    expect(await generateLessonPack("Logaritmo")).toEqual({ ok: false });
  });
});
