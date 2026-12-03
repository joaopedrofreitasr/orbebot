import {
  BookOpen,
  ChartColumn,
  CircleCheck,
  House,
  Layers,
  MessageCircle,
  Presentation,
  type LucideIcon,
} from "lucide-react";
import { messages } from "@/lib/i18n/pt-BR";

export type NavItemId =
  "home" | "lesson" | "chat" | "flashcards" | "questions" | "materials" | "progress";

export type NavItem = {
  id: NavItemId;
  href: string;
  label: string;
  /** Rótulo curto usado na barra inferior do celular. */
  shortLabel: string;
  icon: LucideIcon;
  /** Aparece direto na barra inferior; os demais ficam em "Mais". */
  inBottomBar: boolean;
};

const t = messages.nav;

// Grupo "Aprender" (único do MVP). Campus e Escola são fase 2.
export const learnItems: readonly NavItem[] = [
  { id: "home", href: "/", label: t.home, shortLabel: t.home, icon: House, inBottomBar: true },
  {
    id: "lesson",
    href: "/aula",
    label: t.lesson,
    shortLabel: t.lessonShort,
    icon: Presentation,
    inBottomBar: true,
  },
  {
    id: "chat",
    href: "/chat",
    label: t.chat,
    shortLabel: t.chatShort,
    icon: MessageCircle,
    inBottomBar: true,
  },
  {
    id: "flashcards",
    href: "/flashcards",
    label: t.flashcards,
    shortLabel: t.flashcardsShort,
    icon: Layers,
    inBottomBar: true,
  },
  {
    id: "questions",
    href: "/questoes",
    label: t.questions,
    shortLabel: t.questions,
    icon: CircleCheck,
    inBottomBar: false,
  },
  {
    id: "materials",
    href: "/materiais",
    label: t.materials,
    shortLabel: t.materials,
    icon: BookOpen,
    inBottomBar: false,
  },
  {
    id: "progress",
    href: "/progresso",
    label: t.progress,
    shortLabel: t.progress,
    icon: ChartColumn,
    inBottomBar: false,
  },
];

/** Item ativo: "/" só casa exatamente; os demais casam também com subrotas. */
export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
