/**
 * Texto do Orbe no chat → blocos para a tela. Formato pedido no CHAT_SYSTEM:
 * parágrafos, **negrito**, listas ("- " ou "1. "), $...$ e $$...$$ (LaTeX).
 * Sem HTML vindo do modelo: só texto e LaTeX (renderizado pelo KaTeX).
 * Funciona com texto incompleto (streaming): marcas sem par viram texto.
 */

export type Inline = { kind: "text" | "math"; value: string; bold: boolean };

export type Block =
  | { kind: "paragraph"; inlines: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  /** Contas seguidas ficam juntas numa caixa, uma por linha. */
  | { kind: "math"; lines: string[] };

const LIST_ITEM = /^\s*(?:([-*•])|(\d{1,2})[.)])\s+(.*)$/;

export function parseRichText(raw: string): Block[] {
  const blocks: Block[] = [];
  // 1) Blocos $$...$$ (podem ocupar várias linhas). Também aceita \[...\].
  const parts = raw.split(/(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\])/g);
  for (const part of parts) {
    if (!part) continue;
    const display = /^\$\$([\s\S]+)\$\$$/.exec(part) ?? /^\\\[([\s\S]+)\\\]$/.exec(part);
    if (display?.[1]?.trim()) {
      const prev = blocks.at(-1);
      if (prev?.kind === "math") prev.lines.push(display[1].trim());
      else blocks.push({ kind: "math", lines: [display[1].trim()] });
      continue;
    }
    // Só quebras de linha entre duas contas: continuam na mesma caixa.
    if (!part.trim()) continue;
    textBlocks(part, blocks);
  }
  return blocks;
}

function textBlocks(text: string, out: Block[]): void {
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    const joined = paragraph.join(" ").trim();
    if (joined) out.push({ kind: "paragraph", inlines: parseInline(joined) });
    paragraph = [];
  };
  const flushList = () => {
    if (list && list.items.length > 0) {
      out.push({ kind: "list", ordered: list.ordered, items: list.items.map(parseInline) });
    }
    list = null;
  };

  for (const line of text.split("\n")) {
    const item = LIST_ITEM.exec(line);
    if (item) {
      flushParagraph();
      const ordered = Boolean(item[2]);
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push(item[3] ?? "");
    } else if (line.trim() === "") {
      flushParagraph();
      flushList();
    } else if (list && /^\s{2,}\S/.test(line)) {
      // Continuação do item da lista.
      list.items[list.items.length - 1] += ` ${line.trim()}`;
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
}

/** $...$ (ou \(...\)) vira matemática; **...** liga e desliga o negrito. */
export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let bold = false;
  const pieces = text.split(/((?<!\\)\$[^$\n]+?(?<!\\)\$|\\\(.+?\\\))/g);
  for (const piece of pieces) {
    if (!piece) continue;
    const math = /^\$([^$]+)\$$/.exec(piece) ?? /^\\\((.+)\\\)$/.exec(piece);
    if (math?.[1]?.trim()) {
      out.push({ kind: "math", value: math[1].trim(), bold });
      continue;
    }
    const segments = piece.split("**");
    segments.forEach((seg, i) => {
      if (i > 0) bold = !bold;
      const value = seg.replace(/\\\$/g, "$");
      if (value) out.push({ kind: "text", value, bold });
    });
  }
  return out;
}
