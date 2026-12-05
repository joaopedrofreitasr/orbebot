import { describe, expect, it } from "vitest";
import { keywords, localMatch, searchCatalog, toMatchResult } from "./match";
import { ALL_ORBE_LINES, ORBE_LINES, orbeLinePath, pickLine } from "./orbe-lines";
import { CATALOG_TOPICS } from "./topics";

const items = CATALOG_TOPICS.map((t) => ({ slug: t.slug, title: t.title }));

describe("busca da aula pronta pelo pedido do aluno", () => {
  it("ignora palavras de pedido e acentos", () => {
    expect(keywords("Quero aprender PORCENTAGEM, por favor")).toEqual(["porcentagem"]);
  });

  it("acha pelo título exato ou por todas as palavras do título", () => {
    expect(localMatch("Teorema de Pitágoras", items)).toBe(
      items.find((i) => i.title === "Teorema de Pitágoras")?.slug,
    );
    expect(localMatch("quero uma aula de juros compostos", items)).toBe("juros-compostos");
  });

  it("não decide sozinha quando o pedido é vago ou é apelido (o Haiku decide)", () => {
    expect(localMatch("bhaskara", items)).toBeNull();
    expect(localMatch("funções", items)).toBeNull();
  });

  it("ranqueia aulas parecidas", () => {
    const top = searchCatalog("logaritmo", items).map((s) => s.slug);
    expect(top[0]).toBe("logaritmo");
    expect(top.length).toBeLessThanOrEqual(3);
  });

  it("só aceita do Haiku slugs que existem no catálogo", () => {
    expect(
      toMatchResult({ status: "match", slug: "juros-compostos", suggestions: [] }, items, "x"),
    ).toEqual({
      kind: "match",
      slug: "juros-compostos",
    });
    const invented = toMatchResult(
      {
        status: "match",
        slug: "aula-inventada",
        suggestions: ["juros-simples", "outra-inventada"],
      },
      items,
      "juros",
    );
    expect(invented).toEqual({ kind: "suggest", slugs: ["juros-simples"] });
    expect(toMatchResult({ status: "off_topic", slug: null, suggestions: [] }, items, "x")).toEqual(
      {
        kind: "off_topic",
      },
    );
  });
});

describe("falas gravadas do Orbe", () => {
  it("têm caminho fixo por versão e sorteio por tipo", () => {
    expect(ALL_ORBE_LINES.length).toBe(Object.values(ORBE_LINES).flat().length);
    expect(orbeLinePath(0)).toMatch(/^falas\/[a-z0-9]+\/0\.mp3$/);
    expect(ORBE_LINES.greeting).toContain(pickLine("greeting", () => 0.5));
  });
});
