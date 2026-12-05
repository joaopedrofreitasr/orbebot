import type { Metadata } from "next";
import { Suspense } from "react";
import { StudyTimer } from "@/components/progress/study-timer";
import { z } from "zod";
import { ChatView } from "@/components/chat/chat-view";
import type { ChatEntry } from "@/components/chat/use-chat";
import { requireStudent } from "@/lib/auth/session";
import { groupConversations, type ConversationSummary } from "@/lib/chat/groups";
import { messages } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: `${messages.chat.title} · Orbe` };

const conversationRows = z.array(
  z.object({ id: z.uuid(), title: z.string().nullable(), updated_at: z.string() }),
);
const messageRows = z.array(
  z.object({ id: z.uuid(), role: z.enum(["user", "assistant"]), content: z.string() }),
);

/** Chat com o Orbe. `?c=<id>` abre uma conversa; sem ele, conversa nova. */
export default function ChatPage({ searchParams }: PageProps<"/chat">) {
  return (
    <>
      <StudyTimer kind="chat" />
      <Suspense fallback={<div className="min-h-dvh" aria-busy="true" />}>
        <ChatLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ChatLoader({ searchParams }: { searchParams: PageProps<"/chat">["searchParams"] }) {
  const { c, q } = await searchParams;
  const question = typeof q === "string" ? q.trim().slice(0, 2000) : "";
  const requested = z.uuid().safeParse(c);
  const student = await requireStudent();
  const supabase = await createClient();

  // RLS: o aluno só lê as próprias conversas e mensagens.
  const listRes = await supabase
    .from("conversations")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  const list = conversationRows.safeParse(listRes.data ?? []);
  const conversations: ConversationSummary[] = list.success
    ? list.data.map((r) => ({
        id: r.id,
        title: r.title || messages.chat.newConversation,
        updatedAt: r.updated_at,
      }))
    : [];

  let conversationId: string | null = null;
  let initial: ChatEntry[] = [];
  const current = requested.success ? conversations.find((x) => x.id === requested.data) : null;
  if (current) {
    const res = await supabase
      .from("messages")
      .select("id, role, content")
      .eq("conversation_id", current.id)
      .order("created_at", { ascending: true })
      .limit(200);
    const rows = messageRows.safeParse(res.data ?? []);
    conversationId = current.id;
    initial = rows.success ? rows.data : [];
  }

  return (
    <ChatView
      key={conversationId ?? "new"}
      conversationId={conversationId}
      title={current?.title ?? null}
      initial={initial}
      groups={groupConversations(conversations)}
      grade={student.grade}
      question={conversationId ? undefined : question || undefined}
    />
  );
}
