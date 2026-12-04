import { describe, expect, it } from "vitest";
import { callSeconds, textUsage } from "./daily-usage";
import { evaluateCallLimit } from "./limits";

const rows = [
  { feature: "chat", input_tokens: 100, output_tokens: 50, audio_seconds: 0 },
  { feature: "lesson", input_tokens: 200, output_tokens: 1000, audio_seconds: 0 },
  { feature: "call", input_tokens: 90_000, output_tokens: 3000, audio_seconds: 600 },
  { feature: "call", input_tokens: 80_000, output_tokens: 2000, audio_seconds: 300 },
];

describe("uso do dia", () => {
  it("os tokens da call não entram no limite do texto", () => {
    expect(textUsage(rows)).toEqual({ messages: 2, tokens: 1350 });
  });

  it("a call conta minutos de voz", () => {
    expect(callSeconds(rows)).toBe(900);
    expect(evaluateCallLimit(900, 60)).toEqual({ status: "ok" });
    expect(evaluateCallLimit(3600, 60)).toEqual({ status: "blocked" });
  });
});
