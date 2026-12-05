"use client";

import { ArrowUp, ChevronRight, Menu, Mic, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Mascot } from "@/components/ui/mascot";
import type { ConversationGroup } from "@/lib/chat/groups";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { RichText } from "./rich-text";
import { useChat, type ChatEntry } from "./use-chat";

const t = messages.chat;
const MAX_CHARS = 2000;

type Props = {
  conversationId: string | null;
  title: string | null;
  initial: ChatEntry[];
  /** Conversas já agrupadas no servidor (Hoje / Esta semana / Antes). */
  groups: ConversationGroup[];
  grade: number | null;
  /** Pergunta vinda do Início: já aparece no campo (o aluno confirma o envio). */
  question?: string;
};

/** Tela do chat (Chat.dc.html): conversas à esquerda, mensagens e campo de envio. */
export function ChatView({ conversationId, title, initial, groups, grade, question }: Props) {
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [draft, setDraft] = useState(question ?? "");
  const [topic, setTopic] = useState(title);

  const onSaved = useCallback(
    (id: string, isNew: boolean) => {
      // Conversa nova: a URL passa a apontar para ela; a lista é recarregada.
      if (isNew) router.replace(`/chat?c=${id}`, { scroll: false });
      else router.refresh();
    },
    [router],
  );
  const { entries, streaming, send } = useChat({ conversationId, initial, onSaved });

  const submit = (text: string) => {
    if (!text.trim() || text.length > MAX_CHARS) return;
    if (!topic) setTopic(text.trim().slice(0, 120));
    setDraft("");
    void send(text);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    submit(draft);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter envia; Shift+Enter quebra a linha.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(draft);
    }
  };

  // Rola até a última mensagem quando chega texto novo.
  const endRef = useRef<HTMLDivElement>(null);
  const lastContent = entries.at(-1)?.content;
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
  }, [entries.length, lastContent]);

  const liveHref = topic ? `/aula?tema=${encodeURIComponent(topic.slice(0, 200))}` : "/aula";
  const lastAssistant = [...entries].reverse().find((e) => e.role === "assistant");

  return (
    <div className="-mx-5 -mt-6 flex h-[calc(100dvh-6rem)] md:-mx-8 md:-my-7 md:h-dvh">
      {/* Lista de conversas: coluna fixa no computador, gaveta no celular. */}
      <aside
        id="chat-conversas"
        aria-label={t.conversations}
        className={cn(
          "flex w-[280px] shrink-0 flex-col gap-3 border-r border-[#1f1f23] bg-bg px-4 py-6",
          "max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:z-50 max-lg:shadow-2xl",
          drawer ? "max-lg:flex" : "max-lg:hidden",
        )}
      >
        <div className="flex items-center gap-2">
          <Link
            href="/chat"
            onClick={() => setDrawer(false)}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-field bg-primary-bg text-sm font-semibold text-primary-fg hover:brightness-90"
          >
            <Plus className="size-4" aria-hidden="true" strokeWidth={2.6} />
            {t.newConversation}
          </Link>
          <button
            type="button"
            onClick={() => setDrawer(false)}
            aria-label={t.hideConversations}
            className="grid size-11 place-items-center rounded-full border border-border lg:hidden"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
          {groups.length === 0 ? (
            <p className="px-2 pt-2 text-sm text-muted">{t.noConversations}</p>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="flex flex-col gap-1">
                <h2 className="px-2 pt-3 pb-1 text-[11px] font-semibold tracking-[.08em] text-faint uppercase">
                  {t.groups[group.key]}
                </h2>
                {group.items.map((c) => {
                  const active = c.id === conversationId;
                  return (
                    <Link
                      key={c.id}
                      href={`/chat?c=${c.id}`}
                      onClick={() => setDrawer(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center rounded-field px-3 py-2 text-sm",
                        active
                          ? "bg-panel-3 font-semibold text-text"
                          : "text-[#a1a1aa] hover:bg-panel-2 hover:text-text",
                      )}
                    >
                      <span className="line-clamp-2">{c.title}</span>
                    </Link>
                  );
                })}
              </div>
            ))
          )}
        </nav>
        <p className="rounded-2xl border border-border bg-panel p-3.5 text-[13px] leading-relaxed text-[#a1a1aa]">
          {t.schoolNote}
        </p>
      </aside>
      {drawer && (
        <button
          type="button"
          aria-label={t.hideConversations}
          onClick={() => setDrawer(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      <section className="flex min-w-0 flex-1 flex-col" aria-label={t.title}>
        <header className="flex items-center justify-between gap-3 border-b border-[#1f1f23] px-5 py-3 md:px-8 md:py-[18px]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label={t.showConversations}
              aria-controls="chat-conversas"
              aria-expanded={drawer}
              className="grid size-11 place-items-center rounded-full border border-border lg:hidden"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <Mascot size={44} alt="" className="rounded-full" />
            <div>
              <h1 className="text-base font-semibold">{t.orbe}</h1>
              <p className="flex items-center gap-1.5 text-xs text-muted">
                <span className="size-[7px] rounded-full bg-success" aria-hidden="true" />
                {grade ? t.roleWithGrade(grade) : t.role}
              </p>
            </div>
          </div>
          <Link
            href={liveHref}
            className="flex min-h-11 items-center gap-2 rounded-pill border border-[#2a2a30] bg-panel px-4 text-sm hover:border-border-strong"
          >
            <Mic className="size-4" aria-hidden="true" />
            <span className="max-sm:sr-only">{t.toLive}</span>
          </Link>
        </header>

        <div role="log" aria-live="polite" aria-busy={streaming} className="flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-5 py-7 md:px-8">
            {entries.length === 0 && (
              <div className="flex flex-col items-center gap-4 pt-10 text-center">
                <Mascot size={120} alt="" />
                <h2 className="text-xl font-semibold">{t.emptyTitle}</h2>
                <p className="max-w-md text-sm text-muted">{t.emptyHint}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {t.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => submit(s)}
                      className="min-h-11 rounded-pill border border-[#33333a] bg-[#0f0f11] px-4 text-sm hover:border-border-strong"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {entries.map((entry) =>
              entry.role === "user" ? (
                <div
                  key={entry.id}
                  className="max-w-[85%] self-end rounded-[20px_20px_6px_20px] bg-primary-bg px-[18px] py-3 text-[15px] leading-normal whitespace-pre-wrap text-primary-fg md:max-w-[70%]"
                >
                  <span className="sr-only">{t.you}: </span>
                  {entry.content}
                </div>
              ) : (
                <div key={entry.id} className="flex items-start gap-3.5">
                  <Mascot size={36} alt="" className="mt-0.5 rounded-full" />
                  <div className="flex min-w-0 flex-col gap-3">
                    <div className="rounded-[6px_20px_20px_20px] border border-border bg-[#141417] px-5 py-4 text-[15px] leading-relaxed text-[#e4e4e7]">
                      <span className="sr-only">{t.orbe}: </span>
                      {entry.content ? (
                        <RichText text={entry.content} />
                      ) : !entry.error ? (
                        <span className="text-muted">{t.thinking}</span>
                      ) : null}
                      {entry.error && (
                        <p role="alert" className={cn("text-danger", entry.content && "mt-3")}>
                          {entry.error}
                        </p>
                      )}
                    </div>

                    {entry === lastAssistant && !streaming && entry.content && (
                      <div className="flex flex-col gap-2">
                        <Link
                          href={liveHref}
                          className="flex max-w-[420px] items-center gap-3.5 rounded-2xl border border-border bg-[#0f0f11] px-4 py-3 hover:border-border-strong"
                        >
                          <span
                            aria-hidden="true"
                            className="grid h-10 w-14 place-items-center rounded-lg border border-[#2a2a30] bg-panel-2 font-hand text-xl"
                          >
                            x=?
                          </span>
                          <span className="flex-1 text-sm">
                            <b className="font-semibold">{t.seeOnBoard}</b>
                            <br />
                            <span className="text-xs text-muted">{t.seeOnBoardHint}</span>
                          </span>
                          <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                        </Link>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => submit(t.explainAgainMessage)}
                            className="min-h-11 rounded-pill border border-[#33333a] bg-[#0f0f11] px-4 text-[13px] hover:border-border-strong"
                          >
                            {t.explainAgain}
                          </button>
                          {topic && (
                            <Link
                              href={`/flashcards?tema=${encodeURIComponent(topic.slice(0, 120))}`}
                              className="inline-flex min-h-11 items-center rounded-pill border border-[#33333a] bg-[#0f0f11] px-4 text-[13px] hover:border-border-strong"
                            >
                              {t.makeFlashcards}
                            </Link>
                          )}
                          {topic && (
                            <Link
                              href={`/questoes?tema=${encodeURIComponent(topic.slice(0, 120))}`}
                              className="inline-flex min-h-11 items-center rounded-pill border border-[#33333a] bg-[#0f0f11] px-4 text-[13px] hover:border-border-strong"
                            >
                              {t.practice}
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="mx-auto w-full max-w-[860px] px-5 pt-3 pb-4 md:px-8 md:pb-6"
        >
          <div className="flex items-end gap-2.5 rounded-[26px] border border-[#2f2f35] bg-panel py-2 pr-2.5 pl-5 focus-within:border-border-strong">
            <label htmlFor="chat-msg" className="sr-only">
              {t.inputLabel}
            </label>
            <textarea
              id="chat-msg"
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              maxLength={MAX_CHARS}
              placeholder={t.inputPlaceholder}
              className="[field-sizing:content] max-h-40 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[15px] text-text outline-none placeholder:text-faint"
            />
            <Link
              href={liveHref}
              aria-label={t.talk}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1b1b1f] text-[#e4e4e7] hover:brightness-125"
            >
              <Mic className="size-5" aria-hidden="true" />
            </Link>
            <button
              type="submit"
              aria-label={t.send}
              disabled={streaming || !draft.trim()}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-bg text-primary-fg hover:brightness-90 disabled:opacity-40"
            >
              <ArrowUp className="size-5" aria-hidden="true" strokeWidth={2.4} />
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-faint">{t.footer}</p>
        </form>
      </section>
    </div>
  );
}
