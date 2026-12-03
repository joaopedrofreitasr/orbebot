import { afterEach, describe, expect, it, vi } from "vitest";
import { evaluateLimit, limitConfig, startOfDayBrasilia } from "./limits";
import { downgrade, modelFor } from "./models";
import { estimateCostUsd } from "./pricing";

const cfg = { messages: 60, hardMessages: 120, tokens: 1000, hardTokens: 2000 };

describe("limite diário", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("ok, degradado e bloqueado", () => {
    expect(evaluateLimit({ messages: 59, tokens: 0 }, cfg)).toEqual({ status: "ok" });
    expect(evaluateLimit({ messages: 60, tokens: 0 }, cfg)).toEqual({ status: "degraded" });
    expect(evaluateLimit({ messages: 0, tokens: 1500 }, cfg)).toEqual({ status: "degraded" });
    expect(evaluateLimit({ messages: 120, tokens: 0 }, cfg)).toEqual({ status: "blocked" });
    expect(evaluateLimit({ messages: 0, tokens: 2000 }, cfg)).toEqual({ status: "blocked" });
  });

  it("lê do ambiente, com padrões", () => {
    vi.stubEnv("AI_DAILY_MESSAGE_LIMIT", "10");
    vi.stubEnv("AI_DAILY_HARD_LIMIT", "");
    expect(limitConfig()).toMatchObject({ messages: 10, hardMessages: 20 });
    vi.stubEnv("AI_DAILY_MESSAGE_LIMIT", "abc");
    expect(limitConfig().messages).toBe(60);
  });

  it("o dia vira à meia-noite de Brasília", () => {
    expect(startOfDayBrasilia(new Date("2026-12-03T02:59:00Z"))).toBe("2026-12-02T03:00:00.000Z");
    expect(startOfDayBrasilia(new Date("2026-12-03T03:00:00Z"))).toBe("2026-12-03T03:00:00.000Z");
  });
});

describe("modelos e preços", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("modelo vem do ambiente, com padrão", () => {
    vi.stubEnv("AI_MODEL_DEFAULT", "");
    expect(modelFor("default")).toBe("claude-sonnet-5-5");
    vi.stubEnv("AI_MODEL_FAST", "claude-haiku-5-5");
    expect(modelFor(downgrade())).toBe("claude-haiku-5-5");
    vi.stubEnv("AI_MODEL_FAST", "gpt; rm -rf");
    expect(modelFor("fast")).toBe("claude-haiku-5-5");
  });

  it("custo estimado", () => {
    const u = {
      inputTokens: 1_000_000,
      outputTokens: 1_000_000,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };
    expect(estimateCostUsd("claude-sonnet-5-5", u)).toBe(12);
    expect(estimateCostUsd("claude-haiku-5-5", u)).toBe(0.6);
  });
});
