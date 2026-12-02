import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { clampPercent, Progress } from "./progress";

describe("clampPercent", () => {
  it("converte para porcentagem e limita entre 0 e 100", () => {
    expect(clampPercent(42, 100)).toBe(42);
    expect(clampPercent(7, 10)).toBe(70);
    expect(clampPercent(-5, 100)).toBe(0);
    expect(clampPercent(150, 100)).toBe(100);
  });

  it("devolve 0 para entradas inválidas", () => {
    expect(clampPercent(Number.NaN, 100)).toBe(0);
    expect(clampPercent(5, 0)).toBe(0);
  });
});

describe("Progress", () => {
  it("expõe progressbar com nome e valor acessíveis", () => {
    render(<Progress value={7} max={10} label="Questões" />);
    const bar = screen.getByRole("progressbar", { name: "Questões" });
    expect(bar).toHaveAttribute("aria-valuenow", "70");
  });
});
