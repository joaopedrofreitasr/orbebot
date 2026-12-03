import { describe, expect, it } from "vitest";
import { ORBE_PERSONA as AGENT_PERSONA } from "@/agent/src/persona";
import { estimateCostUsd as agentCost } from "@/agent/src/pricing";
import { ORBE_PERSONA } from "./personas";
import { estimateCostUsd } from "./pricing";

// O agente de voz é publicado sozinho no LiveKit Cloud e guarda cópias destes dados.
describe("agente de voz em sincronia com o app", () => {
  it("usa a mesma persona do Orbe", () => {
    expect(AGENT_PERSONA).toBe(ORBE_PERSONA);
  });

  it("usa a mesma tabela de preços", () => {
    const u = { inputTokens: 1e6, outputTokens: 1e6, cacheReadTokens: 1e6, cacheWriteTokens: 1e6 };
    for (const model of ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5", "x"]) {
      expect(agentCost(model, u)).toBe(estimateCostUsd(model, u));
    }
  });
});
