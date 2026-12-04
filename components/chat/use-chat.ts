"use client";

import { useCallback, useRef, useState } from "react";
import { splitChatStream } from "@/lib/chat/stream";
import { messages as t } from "@/lib/i18n/pt-BR";

export type ChatEntry = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Mensagem amigável quando a resposta falhou. */
  error?: string;
};

const errorBody = (body: unknown): string => {
  if (body && typeof body === "object" && "error" in body) {
    const e = (body as { error: unknown }).error;
    if (e && typeof e === "object" && "message" in e && typeof e.message === "string") {
      return e.message;
    }
  }
  return t.ai.errors.failed;
};

/**
 * Conversa com o Orbe: envia a mensagem e mostra a resposta enquanto chega.
 * `onConversation` avisa o id da conversa nova (para atualizar a URL e a lista).
 */
export function useChat({
  conversationId: initialId,
  initial,
  onSaved,
}: {
  conversationId: string | null;
  initial: ChatEntry[];
  onSaved: (conversationId: string, isNew: boolean) => void;
}) {
  const [entries, setEntries] = useState<ChatEntry[]>(initial);
  const [streaming, setStreaming] = useState(false);
  const conversationId = useRef(initialId);
  const seq = useRef(0);

  const patchLast = (patch: Partial<ChatEntry>) =>
    setEntries((list) => {
      const last = list.at(-1);
      return last ? [...list.slice(0, -1), { ...last, ...patch }] : list;
    });

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || streaming) return;
      setStreaming(true);
      const n = ++seq.current;
      setEntries((list) => [
        ...list,
        { id: `local-u-${n}`, role: "user", content: message },
        { id: `local-a-${n}`, role: "assistant", content: "" },
      ]);

      try {
        const res = await fetch("/api/orbe/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            conversationId.current
              ? { conversationId: conversationId.current, message }
              : { message },
          ),
        });
        if (!res.ok || !res.body) {
          patchLast({ error: errorBody(await res.json().catch(() => null)) });
          return;
        }
        const id = res.headers.get("x-conversation-id");
        const isNew = !conversationId.current && Boolean(id);
        if (id) conversationId.current = id;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let raw = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          raw += decoder.decode(value, { stream: true });
          const { text: partial, error } = splitChatStream(raw);
          patchLast({ content: partial, ...(error ? { error } : {}) });
        }
        if (conversationId.current) onSaved(conversationId.current, isNew);
      } catch {
        patchLast({ error: t.lesson.networkError });
      } finally {
        setStreaming(false);
      }
    },
    [streaming, onSaved],
  );

  return { entries, streaming, send };
}
