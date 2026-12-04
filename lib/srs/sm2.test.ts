import { describe, expect, it } from "vitest";
import { intervalLabel, NEW_CARD, previewIntervals, schedule } from "./sm2";

const now = new Date("2026-12-04T12:00:00Z");

describe("repetição espaçada (SM-2)", () => {
  it("cartão novo: 1 min, 1 dia, 1 dia, 4 dias", () => {
    const p = previewIntervals(NEW_CARD, now);
    expect(p.again.dueAt.getTime() - now.getTime()).toBe(60_000);
    expect([p.hard.intervalDays, p.good.intervalDays, p.easy.intervalDays]).toEqual([1, 1, 4]);
  });

  it("Bom em sequência: 1, 3 e depois intervalo × facilidade", () => {
    let s = schedule(NEW_CARD, "good", now);
    expect(s.intervalDays).toBe(1);
    s = schedule(s, "good", now);
    expect(s.intervalDays).toBe(3);
    s = schedule(s, "good", now);
    expect(s.intervalDays).toBe(8); // 3 × 2,5 = 7,5 → 8
    expect(s.reps).toBe(3);
  });

  it("os intervalos mudam conforme a resposta (Errei < Difícil < Bom < Fácil)", () => {
    const state = { ease: 2.5, intervalDays: 10, reps: 4, lapses: 0 };
    const p = previewIntervals(state, now);
    expect(p.again.intervalDays).toBe(0);
    expect(p.hard.intervalDays).toBeLessThan(p.good.intervalDays);
    expect(p.good.intervalDays).toBeLessThan(p.easy.intervalDays);
  });

  it("Errei zera a sequência, conta o lapso e baixa a facilidade (mínimo 1,3)", () => {
    const s = schedule({ ease: 1.4, intervalDays: 20, reps: 5, lapses: 1 }, "again", now);
    expect(s).toMatchObject({ ease: 1.3, intervalDays: 0, reps: 0, lapses: 2 });
  });

  it("facilidade não passa de 5 e intervalo não passa de um ano", () => {
    const s = schedule({ ease: 5, intervalDays: 300, reps: 9, lapses: 0 }, "easy", now);
    expect(s.ease).toBe(5);
    expect(s.intervalDays).toBe(365);
  });

  it("rótulos dos botões", () => {
    expect(intervalLabel({ intervalDays: 0 })).toBe("de novo, 1 min");
    expect(intervalLabel({ intervalDays: 1 })).toBe("em 1 dia");
    expect(intervalLabel({ intervalDays: 8 })).toBe("em 8 dias");
    expect(intervalLabel({ intervalDays: 60 })).toBe("em 2 meses");
  });
});
