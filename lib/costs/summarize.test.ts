import { describe, expect, it } from "vitest";
import {
  CATALOG_CALL_SINCE,
  costAccess,
  formatUsd,
  isCostAdmin,
  positiveNumber,
  splitAt,
  summarizeCosts,
  type UsageRow,
} from "./summarize";

const row = (p: Partial<UsageRow>): UsageRow => ({
  feature: "chat",
  model: "claude-haiku-5-5",
  input_tokens: 100,
  output_tokens: 50,
  cache_read_tokens: 0,
  cache_write_tokens: 0,
  cost_usd: 0.01,
  audio_seconds: 0,
  created_at: "2026-12-04T15:00:00Z",
  catalog: false,
  ...p,
});

const now = new Date("2026-12-04T20:00:00Z");

describe("summarizeCosts", () => {
  const rows = [
    row({}),
    row({ feature: "lesson", model: "claude-sonnet-5-5", cost_usd: 0.2 }),
    row({ feature: "call", model: "claude-sonnet-5-5", cost_usd: 0.3, audio_seconds: 600 }),
    row({ feature: "call", model: "claude-sonnet-5-5", cost_usd: 0.1, audio_seconds: 1200 }),
    // Fora do período (8 dias atrás).
    row({ cost_usd: 9, created_at: "2026-11-26T15:00:00Z" }),
  ];

  it("soma por função, modelo e dia só dentro do período", () => {
    const s = summarizeCosts(rows, { now, days: 7, voiceUsdPerMinute: null });
    expect(s.totalUsd).toBeCloseTo(0.61);
    expect(s.byFeature.map((g) => g.key)).toEqual(["call", "lesson", "chat"]);
    expect(s.byFeature[0]).toMatchObject({ calls: 2, tokens: 300 });
    expect(s.byModel[0]?.key).toBe("claude-sonnet-5-5");
    expect(s.byDay).toHaveLength(7);
    expect(s.byDay.at(-1)).toEqual({ day: "2026-12-04", costUsd: expect.closeTo(0.61) });
    expect(s.byDay[0]?.costUsd).toBe(0);
    expect(s.totalWithVoiceUsd).toBeNull();
  });

  it("mede o custo da aula ao vivo (Claude + voz por minuto)", () => {
    const s = summarizeCosts(rows, { now, days: 7, voiceUsdPerMinute: 0.02 });
    expect(s.call.calls).toBe(2);
    expect(s.call.minutes).toBe(30);
    expect(s.call.avgMinutes).toBe(15);
    expect(s.call.avgClaudeUsd).toBeCloseTo(0.2);
    expect(s.call.avgVoiceUsd).toBeCloseTo(0.3);
    expect(s.call.avgTotalUsd).toBeCloseTo(0.5);
    // 0,4 / 30 min de Claude + 0,02/min, vezes 60.
    expect(s.call.hourUsd).toBeCloseTo(2);
    expect(s.totalWithVoiceUsd).toBeCloseTo(1.21);
  });

  it("sem aulas ao vivo não divide por zero", () => {
    const s = summarizeCosts([row({})], { now, days: 7, voiceUsdPerMinute: 0.02 });
    expect(s.call).toMatchObject({ calls: 0, avgMinutes: 0, avgClaudeUsd: 0, avgVoiceUsd: 0 });
  });
});

describe("acesso e formatos", () => {
  it("só e-mails da lista veem o painel", () => {
    expect(isCostAdmin("Dono@Exemplo.com", "outro@x.com, dono@exemplo.com")).toBe(true);
    expect(isCostAdmin("aluno@x.com", "dono@exemplo.com")).toBe(false);
    expect(isCostAdmin("dono@exemplo.com", undefined)).toBe(false);
    expect(isCostAdmin(null, "dono@exemplo.com")).toBe(false);
    expect(isCostAdmin("", ",")).toBe(false);
    expect(isCostAdmin("dono@exemplo.com", '"dono@exemplo.com"')).toBe(true);
    expect(isCostAdmin("dono@exemplo.com", "a@x.com; dono@exemplo.com")).toBe(true);
    expect(isCostAdmin("Joao.Silva+orbe@gmail.com", "joaosilva@gmail.com")).toBe(true);
    expect(isCostAdmin("joaosilva@gmail.com", "joao.silva@googlemail.com")).toBe(true);
    expect(isCostAdmin("joao.silva@empresa.com", "joaosilva@empresa.com")).toBe(false);
    expect(costAccess("dono@exemplo.com", "")).toBe("empty_list");
    expect(costAccess(null, "dono@exemplo.com")).toBe("no_email");
    expect(costAccess("b@x.com", "dono@exemplo.com")).toBe("not_listed");
  });

  it("formata dólares e lê números do ambiente", () => {
    expect(formatUsd(0.0123)).toBe("US$ 0,0123");
    expect(formatUsd(12.5)).toBe("US$ 12,50");
    expect(positiveNumber("0,02")).toBe(0.02);
    expect(positiveNumber("")).toBeNull();
    expect(positiveNumber("-1")).toBeNull();
    expect(positiveNumber("abc")).toBeNull();
  });
});

describe("antes e depois das aulas prontas na call", () => {
  it("separa pelo instante do catálogo", () => {
    const a = row({ created_at: "2026-12-04T18:39:59Z" });
    const b = row({ created_at: CATALOG_CALL_SINCE });
    const c = row({ created_at: "2026-12-04T20:00:00Z" });
    expect(splitAt([a, b, c], CATALOG_CALL_SINCE)).toEqual({ before: [a], after: [b, c] });
  });
});
