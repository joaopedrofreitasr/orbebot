"use client";

import Link from "next/link";
import { LogOut } from "lucide-react";
import { usePathname } from "next/navigation";
import { signOut } from "@/lib/auth/actions";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { isActivePath, learnItems } from "./nav-items";
import { OrbeLogoIcon } from "./orbe-logo";

export type NavStudent = {
  name: string;
  /** Ex.: "2º ano · Ensino Médio" */
  detail: string;
};

type SideNavProps = {
  /** Cartões para revisar hoje (contador do Flashcards). Oculto quando 0 ou ausente. */
  flashcardsDue?: number;
  student?: NavStudent;
  className?: string;
};

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** Menu lateral (desktop e tablet). No celular é substituído pela BottomNav. */
export function SideNav({ flashcardsDue, student, className }: SideNavProps) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={messages.nav.label}
      className={cn(
        "flex w-[248px] flex-col gap-5 border-r border-border bg-bg px-3.5 py-[22px]",
        className,
      )}
    >
      <Link href="/" className="flex items-center gap-3 rounded-field px-2 text-text">
        <OrbeLogoIcon />
        <span className="text-2xl font-semibold tracking-tight">{messages.app.name}</span>
      </Link>

      <div className="flex flex-1 flex-col gap-1">
        <h2 className="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
          {messages.nav.groupLearn}
        </h2>
        <ul className="flex flex-col gap-1">
          {learnItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            const showBadge = item.id === "flashcards" && !!flashcardsDue && flashcardsDue > 0;
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-field px-3 text-sm transition-[background-color,color]",
                    active
                      ? "bg-panel-3 font-semibold text-text"
                      : "text-muted hover:bg-panel-2 hover:text-text",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.9} />
                  <span className="flex-1">{item.label}</span>
                  {showBadge && (
                    <span className="min-w-5 rounded-pill bg-border px-[7px] py-0.5 text-center text-xs text-text-soft tabular-nums">
                      {flashcardsDue}
                      <span className="sr-only"> ({messages.nav.dueToday(flashcardsDue)})</span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {student && (
        <div className="flex items-center gap-3 rounded-[16px] border border-border bg-panel py-2 pr-1 pl-3">
          <span
            aria-hidden="true"
            className="grid size-[38px] shrink-0 place-items-center rounded-full bg-panel-3 text-sm font-semibold"
          >
            {initialsOf(student.name)}
          </span>
          <span className="min-w-0 flex-1 text-sm leading-tight">
            <span className="block truncate font-semibold">{student.name}</span>
            <span className="block truncate text-xs text-muted">{student.detail}</span>
          </span>
          <form action={signOut}>
            <button
              type="submit"
              aria-label={messages.auth.logout}
              title={messages.auth.logout}
              className="grid size-11 place-items-center rounded-full text-muted hover:bg-panel-3 hover:text-text"
            >
              <LogOut aria-hidden="true" className="size-[18px]" strokeWidth={1.9} />
            </button>
          </form>
        </div>
      )}
    </nav>
  );
}
