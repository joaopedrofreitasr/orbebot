import { describe, expect, it } from "vitest";
import { parseInline, parseRichText } from "./rich-text";

describe("texto do Orbe no chat", () => {
  it("separa texto, matemática no meio da frase e negrito", () => {
    expect(parseInline("Use **Bhaskara** em $x^2 - 5x + 6 = 0$.")).toEqual([
      { kind: "text", value: "Use ", bold: false },
      { kind: "text", value: "Bhaskara", bold: true },
      { kind: "text", value: " em ", bold: false },
      { kind: "math", value: "x^2 - 5x + 6 = 0", bold: false },
      { kind: "text", value: ".", bold: false },
    ]);
  });

  it("blocos de conta, parágrafos e listas", () => {
    const blocks = parseRichText(
      "Primeiro calcule o delta:\n$$\\Delta = b^2 - 4ac$$\nDepois:\n\n- some\n- divida\n\n1. passo um\n2. passo dois",
    );
    expect(blocks.map((b) => b.kind)).toEqual(["paragraph", "math", "paragraph", "list", "list"]);
    expect(blocks[1]).toEqual({ kind: "math", lines: ["\\Delta = b^2 - 4ac"] });
    const ordered = blocks[4];
    expect(ordered?.kind === "list" && ordered.ordered).toBe(true);
  });

  it("contas seguidas ficam na mesma caixa", () => {
    expect(parseRichText("Veja:\n$$a = 1$$\n$$b = 2$$\nPronto.")).toEqual([
      { kind: "paragraph", inlines: [{ kind: "text", value: "Veja:", bold: false }] },
      { kind: "math", lines: ["a = 1", "b = 2"] },
      { kind: "paragraph", inlines: [{ kind: "text", value: "Pronto.", bold: false }] },
    ]);
  });

  it("aceita \\( \\) e \\[ \\]", () => {
    expect(parseRichText("a \\(x+1\\) b\n\\[y = 2\\]").map((b) => b.kind)).toEqual([
      "paragraph",
      "math",
    ]);
  });

  it("texto incompleto (streaming): cifrão sem par fica como texto", () => {
    expect(parseInline("o valor de $x^2")).toEqual([
      { kind: "text", value: "o valor de $x^2", bold: false },
    ]);
  });

  it("dinheiro escapado não vira matemática", () => {
    expect(parseInline("custa \\$5 e \\$6")).toEqual([
      { kind: "text", value: "custa $5 e $6", bold: false },
    ]);
  });
});
