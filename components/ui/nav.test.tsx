import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("@/lib/auth/actions", () => ({ signOut: vi.fn() }));

import { BottomNav } from "./bottom-nav";
import { isActivePath } from "./nav-items";
import { initialsOf, SideNav } from "./side-nav";

describe("isActivePath", () => {
  it("'/' só casa exatamente; demais casam com subrotas", () => {
    expect(isActivePath("/", "/")).toBe(true);
    expect(isActivePath("/chat", "/")).toBe(false);
    expect(isActivePath("/chat/123", "/chat")).toBe(true);
    expect(isActivePath("/chatbot", "/chat")).toBe(false);
  });
});

describe("initialsOf", () => {
  it("usa a primeira letra do primeiro e do último nome", () => {
    expect(initialsOf("marina da costa")).toBe("MC");
    expect(initialsOf("Ana")).toBe("A");
    expect(initialsOf("  ")).toBe("");
  });
});

describe("SideNav", () => {
  beforeEach(() => {
    pathname = "/flashcards";
  });

  it("marca o item ativo com aria-current e mostra só o grupo Aprender", () => {
    render(<SideNav flashcardsDue={18} />);
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    const links = within(nav).getAllByRole("link");
    // logo + 7 itens do MVP
    expect(links).toHaveLength(8);
    const active = within(nav).getByRole("link", { current: "page" });
    expect(active).toHaveTextContent("Flashcards");
    expect(active).toHaveTextContent("18");
    expect(within(nav).queryByText("Canais")).not.toBeInTheDocument();
  });

  it("mostra o aluno e o botão Sair", () => {
    render(<SideNav student={{ name: "Ana Souza", detail: "2º ano · Ensino Médio" }} />);
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sair" })).toBeInTheDocument();
  });

  it("esconde o contador quando não há cartões para hoje", () => {
    render(<SideNav flashcardsDue={0} />);
    expect(screen.getByRole("link", { name: "Flashcards" })).toBeInTheDocument();
  });
});

describe("BottomNav", () => {
  it("tem 4 atalhos + botão Mais, e os demais itens ficam no menu Mais", () => {
    pathname = "/questoes";
    render(<BottomNav />);
    const nav = screen.getByRole("navigation", { name: "Navegação" });
    for (const name of ["Início", "Aula", "Chat", "Cartões"]) {
      expect(within(nav).getByRole("link", { name })).toBeInTheDocument();
    }
    expect(within(nav).getByRole("button", { name: "Mais opções" })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Sair", hidden: true })).toBeInTheDocument();
    // Questões fica dentro do popover "Mais" e está ativo
    expect(within(nav).getByRole("link", { name: "Questões", hidden: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
