"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import { memo, useMemo } from "react";
import { parseRichText, type Inline } from "@/lib/chat/rich-text";

/** LaTeX → HTML do KaTeX (sem comandos perigosos: trust desligado). */
function renderTex(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    trust: false,
    strict: "ignore",
    output: "htmlAndMathml", // MathML: leitores de tela leem a fórmula
  });
}

function Inlines({ items }: { items: Inline[] }) {
  return items.map((item, i) => {
    const content =
      item.kind === "math" ? (
        <span dangerouslySetInnerHTML={{ __html: renderTex(item.value, false) }} />
      ) : (
        item.value
      );
    return item.bold ? (
      <strong key={i} className="font-semibold text-text">
        {content}
      </strong>
    ) : (
      <span key={i}>{content}</span>
    );
  });
}

/** Resposta do Orbe: parágrafos, listas e matemática renderizada. */
export const RichText = memo(function RichText({ text }: { text: string }) {
  const blocks = useMemo(() => parseRichText(text), [text]);
  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, i) => {
        if (block.kind === "math") {
          return (
            <div
              key={i}
              className="flex flex-col gap-1 overflow-x-auto rounded-[14px] border border-border bg-[#0c0c0e] px-4 py-3 text-lg [&_.katex-display]:!my-0"
            >
              {block.lines.map((tex, j) => (
                <div key={j} dangerouslySetInnerHTML={{ __html: renderTex(tex, true) }} />
              ))}
            </div>
          );
        }
        if (block.kind === "list") {
          const List = block.ordered ? "ol" : "ul";
          return (
            <List
              key={i}
              className={block.ordered ? "list-decimal space-y-1 pl-6" : "list-disc space-y-1 pl-6"}
            >
              {block.items.map((item, j) => (
                <li key={j}>
                  <Inlines items={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={i}>
            <Inlines items={block.inlines} />
          </p>
        );
      })}
    </div>
  );
});
