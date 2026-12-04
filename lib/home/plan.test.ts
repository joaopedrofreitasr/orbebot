import { describe, expect, it } from "vitest";
import type { TrackTopic } from "@/lib/progress/compute";
import { continueCard, firstName, greetingFor, longDate, suggestions, trackWindow } from "./plan";

describe("saudação", () => {
  it("usa o horário de Brasília", () => {
    expect(greetingFor(new Date("2026-12-04T12:00:00Z"))).toBe("morning"); // 9h
    expect(greetingFor(new Date("2026-12-04T18:00:00Z"))).toBe("afternoon"); // 15h
    expect(greetingFor(new Date("2026-12-05T01:00:00Z"))).toBe("evening"); // 22h
  });

  it("data por extenso e primeiro nome", () => {
    expect(longDate(new Date("2026-12-02T15:00:00Z"))).toBe("Quarta-feira, 2 de dezembro");
    expect(firstName("  Marina Souza ")).toBe("Marina");
    expect(firstName(null)).toBe("");
  });
});

const topic = (slug: string, status: TrackTopic["status"]): TrackTopic => ({
  slug,
  title: slug,
  status,
  percent: null,
  answered: 0,
  watched: false,
});

describe("continuar de onde parou", () => {
  it("tema do catálogo sem aula vista: assistir", () => {
    const c = continueCard("Fatoração", null, new Map(), new Set());
    expect(c).toMatchObject({
      slug: "fatoracao",
      state: "watch",
      lessonHref: "/aula?aula=fatoracao",
    });
  });

  it("aula vista e poucas questões: praticar", () => {
    const c = continueCard(
      "fatoração",
      null,
      new Map([["fatoracao", { hits: 1, total: 2 }]]),
      new Set(["fatoracao"]),
    );
    expect(c).toMatchObject({ state: "practice", missing: 2, percent: 50 });
  });

  it("tema fora do catálogo vai para a aula ao vivo", () => {
    const c = continueCard("Monte Carlo", null, new Map(), new Set());
    expect(c).toMatchObject({ slug: null, lessonHref: "/aula?tema=Monte%20Carlo" });
  });

  it("sem histórico usa o tópico atual da trilha; sem nada, null", () => {
    expect(continueCard(null, topic("fatoracao", "current"), new Map(), new Set())?.state).toBe(
      "new",
    );
    expect(continueCard(null, null, new Map(), new Set())).toBeNull();
  });
});

describe("sugestões", () => {
  it("cartões, erros e resumo pronto (no máximo 3)", () => {
    const focus = continueCard("Fatoração", null, new Map(), new Set());
    const s = suggestions({
      due: 18,
      mostWrong: { topic: "Fatoração", count: 3 },
      focus,
      summaryId: "abc",
    });
    expect(s.map((x) => x.kind)).toEqual(["cards", "mistakes", "lesson"]);
    expect(s[0]).toMatchObject({ minutes: 6 });
  });

  it("sem cartões nem erros: aula e resumo", () => {
    const focus = continueCard("Fatoração", null, new Map(), new Set(["fatoracao"]));
    const s = suggestions({ due: 0, mostWrong: null, focus, summaryId: null });
    expect(s).toEqual([
      {
        kind: "summary",
        topic: "Fatoração",
        ready: false,
        href: "/materiais?tema=Fatora%C3%A7%C3%A3o",
      },
    ]);
  });
});

describe("trilha resumida", () => {
  it("mostra 5 tópicos em volta do atual", () => {
    const track = ["a", "b", "c", "d", "e", "f", "g", "h"].map((s, i) =>
      topic(s, i < 5 ? "done" : i === 5 ? "current" : "todo"),
    );
    expect(trackWindow(track).map((x) => x.slug)).toEqual(["c", "d", "e", "f", "g"]);
    expect(trackWindow(track.slice(0, 3)).map((x) => x.slug)).toEqual(["a", "b", "c"]);
  });
});
