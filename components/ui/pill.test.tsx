import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pill } from "./pill";

describe("Pill", () => {
  it("é um botão e expõe o estado selecionado via aria-pressed", () => {
    render(
      <>
        <Pill selected>Álgebra</Pill>
        <Pill>Funções</Pill>
      </>,
    );
    expect(screen.getByRole("button", { name: "Álgebra" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Funções" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });
});
