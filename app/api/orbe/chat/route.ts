import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AiError, streamClaude, usageOf } from "@/lib/ai/client";
import { checkDailyLimit } from "@/lib/ai/daily-usage";
import { apiError, withApiErrors } from "@/lib/ai/http";
import { modelFor } from "@/lib/ai/models";
import { CHAT_SYSTEM } from "@/lib/ai/personas";
import { chatInputSchema } from "@/lib/ai/schemas";
import { recordUsage } from "@/lib/ai/usage";
import { CHAT_ERROR_MARK } from "@/lib/chat/stream";
import {
  buildChatMessages,
  HISTORY_LIMIT,
  MESSAGE_MAX_CHARS,
  titleFrom,
} from "@/lib/chat/conversation";
import { messages as t } from "@/lib/i18n/pt-BR";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const profileRow = z.object({
  school_id: z.uuid(),
  grade: z.number().int().min(1).max(3).nullable(),
});
const historyRows = z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() }));
const idRow = z.object({ id: z.uuid() });

/**
 * POST /api/orbe/chat { conversationId?, message }
 * Resposta do Orbe em streaming (texto puro). O id da conversa vai no cabeçalho
 * x-conversation-id. Se der erro no meio, o texto termina com CHAT_ERROR_MARK
 * seguido da mensagem amigável.
 */
export const POST = withApiErrors(async (request: NextRequest) => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return apiError("unauthorized");

  const input = chatInputSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return apiError("invalid_input");

  const profile = profileRow.safeParse(
    (await supabase.from("profiles").select("school_id, grade").eq("id", userId).maybeSingle())
      .data,
  );
  if (!profile.success) return apiError("failed");

  const limit = await checkDailyLimit(userId);
  if (limit.status === "blocked") return apiError("limit_reached");

  const { message } = input.data;

  // Conversa: a existente (RLS garante que é do aluno) ou uma nova.
  let conversationId = input.data.conversationId;
  let history: z.infer<typeof historyRows> = [];
  if (conversationId) {
    const owned = idRow.safeParse(
      (await supabase.from("conversations").select("id").eq("id", conversationId).maybeSingle())
        .data,
    );
    if (!owned.success) return apiError("invalid_input");
    const rows = historyRows.safeParse(
      (
        await supabase
          .from("messages")
          .select("role, content")
          .eq("conversation_id", conversationId)
          .order("created_at", { ascending: false })
          .limit(HISTORY_LIMIT)
      ).data ?? [],
    );
    history = rows.success ? rows.data.reverse() : [];
  } else {
    const created = idRow.safeParse(
      (
        await supabase
          .from("conversations")
          .insert({ title: titleFrom(message) })
          .select("id")
          .single()
      ).data,
    );
    if (!created.success) return apiError("failed");
    conversationId = created.data.id;
  }

  const saved = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, role: "user", content: message });
  if (saved.error) return apiError("failed");

  const schoolId = profile.data.school_id;
  const convId = conversationId;
  const claudeMessages = buildChatMessages(history, message, profile.data.grade);
  const encoder = new TextEncoder();

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let sent = "";
      try {
        const result = await streamClaude(
          {
            model: modelFor("fast"),
            system: CHAT_SYSTEM,
            messages: claudeMessages,
            maxTokens: 4_000,
            effort: "low",
          },
          (delta) => {
            sent += delta;
            controller.enqueue(encoder.encode(delta));
          },
        );
        await recordUsage({
          userId,
          schoolId,
          feature: "chat",
          model: result.model,
          usage: result.usage,
        });
        const content = result.text.trim().slice(0, MESSAGE_MAX_CHARS);
        if (content) {
          await supabase.from("messages").insert({
            conversation_id: convId,
            role: "assistant",
            content,
            model: result.model,
            input_tokens: result.usage.inputTokens,
            output_tokens: result.usage.outputTokens,
          });
        }
        // Sobe a conversa na lista (updated_at muda pelo gatilho).
        await supabase
          .from("conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", convId);
        if (!content && !sent) {
          controller.enqueue(encoder.encode(`${CHAT_ERROR_MARK}${t.ai.errors.failed}`));
        }
      } catch (err) {
        const spent = usageOf(err);
        if (spent) {
          await recordUsage({ userId, schoolId, feature: "chat", ...spent });
        }
        const friendly =
          err instanceof AiError && err.code === "refused"
            ? t.ai.errors.refused
            : err instanceof AiError && (err.code === "rate_limited" || err.code === "overloaded")
              ? t.ai.errors.busy
              : t.ai.errors.failed;
        controller.enqueue(encoder.encode(`${CHAT_ERROR_MARK}${friendly}`));
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(body, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-conversation-id": convId,
      "x-orbe-degraded": limit.status === "degraded" ? "1" : "0",
    },
  });
});
