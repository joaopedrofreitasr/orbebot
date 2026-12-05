"use client";

import { Ellipsis, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { signOut } from "@/lib/auth/actions";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";
import { isActivePath, learnItems, type NavItem } from "./nav-items";

type BottomNavProps = {
  flashcardsDue?: number;
  className?: string;
};

const MORE_MENU_ID = "bottom-nav-more";

/**
 * Barra inferior do celular: Início, Aula, Chat, Cartões e "Mais".
 * "Mais" abre um painel (Popover API nativa: fecha com Esc e clique fora).
 */
export function BottomNav({ flashcardsDue, className }: BottomNavProps) {
  const pathname = usePathname();
  const moreRef = useRef<HTMLDivElement>(null);

  const mainItems = learnItems.filter((i) => i.inBottomBar);
  const moreItems = learnItems.filter((i) => !i.inBottomBar);
  const moreActive = moreItems.some((i) => isActivePath(pathname, i.href));

  const closeMore = () => {
    const el = moreRef.current;
    if (el && typeof el.hidePopover === "function" && el.matches(":popover-open")) {
      el.hidePopover();
    }
  };

  return (
    <nav
      aria-label={messages.nav.mobileLabel}
      className={cn(
        "border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur",
        className,
      )}
    >
      <ul className="grid grid-cols-5">
        {mainItems.map((item) => (
          <li key={item.id}>
            <BottomLink
              item={item}
              active={isActivePath(pathname, item.href)}
              badge={item.id === "flashcards" ? flashcardsDue : undefined}
            />
          </li>
        ))}
        <li>
          <button
            type="button"
            popoverTarget={MORE_MENU_ID}
            aria-label={messages.nav.moreMenu}
            className={cn(
              "flex min-h-14 w-full flex-col items-center justify-center gap-1 text-[11px]",
              moreActive ? "font-semibold text-text" : "text-muted",
            )}
          >
            <Ellipsis aria-hidden="true" className="size-5" strokeWidth={1.9} />
            <span>{messages.nav.more}</span>
          </button>
        </li>
      </ul>

      <div
        ref={moreRef}
        id={MORE_MENU_ID}
        popover="auto"
        className="inset-auto right-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] left-3 m-0 rounded-card border border-border-strong bg-panel p-2 text-text shadow-2xl"
      >
        <ul className="flex flex-col gap-1">
          {moreItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  onClick={closeMore}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-field px-3 text-sm",
                    active ? "bg-panel-3 font-semibold" : "text-text-soft hover:bg-panel-2",
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" strokeWidth={1.9} />
                  {item.label}
                </Link>
              </li>
            );
          })}
          <li className="mt-1 border-t border-border pt-1">
            <form action={signOut}>
              <button
                type="submit"
                className="flex min-h-11 w-full items-center gap-3 rounded-field px-3 text-sm text-text-soft hover:bg-panel-2"
              >
                <LogOut aria-hidden="true" className="size-5" strokeWidth={1.9} />
                {messages.auth.logout}
              </button>
            </form>
          </li>
        </ul>
      </div>
    </nav>
  );
}

function BottomLink({ item, active, badge }: { item: NavItem; active: boolean; badge?: number }) {
  const Icon = item.icon;
  const showBadge = !!badge && badge > 0;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px]",
        active ? "font-semibold text-text" : "text-muted",
      )}
    >
      <span className="relative">
        <Icon aria-hidden="true" className="size-5" strokeWidth={1.9} />
        {showBadge && (
          <span className="absolute -top-1.5 -right-3 min-w-4 rounded-pill bg-primary-bg px-1 text-center text-[10px] leading-4 font-semibold text-primary-fg tabular-nums">
            {badge}
          </span>
        )}
      </span>
      <span>
        {item.shortLabel}
        {showBadge && <span className="sr-only"> ({messages.nav.dueToday(badge)})</span>}
      </span>
    </Link>
  );
}
