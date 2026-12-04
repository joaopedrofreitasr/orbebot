import { afterEach, describe, expect, it, vi } from "vitest";
import { ENCOURAGEMENTS, EncouragementDeck, withEncouragement } from "./encouragement";

describe("frases de incentivo", () => {
  afterEach(() => vi.useRealTimers());

  it("são 15, curtas e sem pergunta", () => {
    expect(ENCOURAGEMENTS).toHaveLength(15);
    expect(new Set(ENCOURAGEMENTS).size).toBe(15);
    for (const f of ENCOURAGEMENTS) {
      expect(f.length).toBeLessThanOrEqual(110);
      expect(f).not.toContain("?");
    }
  });

  it("não repete até usar todas", () => {
    const deck = new EncouragementDeck(() => 0.5);
    const seen = Array.from({ length: 15 }, () => deck.next());
    expect(new Set(seen).size).toBe(15);
  });

  it("fala enquanto prepara e para quando fica pronto", async () => {
    vi.useFakeTimers();
    const said: string[] = [];
    let finish: (v: string) => void = () => undefined;
    const work = new Promise<string>((r) => (finish = r));
    const p = withEncouragement(work, (t) => said.push(t), new EncouragementDeck(), {
      first: 1500,
      next: 10_000,
      max: 4,
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(said).toHaveLength(0); // aula do cache: sem frase
    await vi.advanceTimersByTimeAsync(600);
    expect(said).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(said).toHaveLength(2);
    finish("pronto");
    await expect(p).resolves.toBe("pronto");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(said).toHaveLength(2);
  });

  it("no máximo 4 frases numa espera longa", async () => {
    vi.useFakeTimers();
    const said: string[] = [];
    void withEncouragement(
      new Promise(() => undefined),
      (t) => said.push(t),
      new EncouragementDeck(),
    );
    await vi.advanceTimersByTimeAsync(120_000);
    expect(said).toHaveLength(4);
  });
});
