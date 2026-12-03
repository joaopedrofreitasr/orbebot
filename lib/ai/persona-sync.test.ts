import { describe, expect, it } from "vitest";
import {
  ACTION_TYPES as AGENT_ACTION_TYPES,
  CALL_BOARD_RPC as AGENT_BOARD_RPC,
  FIGURE_ELEMENTS as AGENT_FIGURE_ELEMENTS,
  FIGURE_FIELDS as AGENT_FIGURE_FIELDS,
  boardLayoutGuide as agentBoardLayoutGuide,
  figureGuide as agentFigureGuide,
} from "@/agent/src/board-contract";
import { figureGuide } from "@/components/whiteboard/figure-guide";
import { boardLayoutGuide } from "@/components/whiteboard/layout-guide";
import { FIGURE_ELEMENTS, FIGURE_FIELDS } from "@/components/whiteboard/figures";
import { ORBE_PERSONA as AGENT_PERSONA } from "@/agent/src/persona";
import { estimateCostUsd as agentCost } from "@/agent/src/pricing";
import { ORBE_PERSONA } from "./personas";
import { ACTION_TYPES } from "@/components/whiteboard/schema";
import { CALL_BOARD_RPC } from "@/lib/call/board-contract";
import { ATTR_VOICE_LAB, VOICE_IDS } from "@/lib/call/voice-lab";
import {
  ATTR_VOICE_LAB as AGENT_ATTR_VOICE_LAB,
  VOICE_IDS as AGENT_VOICE_IDS,
} from "@/agent/src/voices";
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

  it("fala com a lousa pelo mesmo método e com as mesmas ações", () => {
    expect(AGENT_BOARD_RPC).toBe(CALL_BOARD_RPC);
    expect([...AGENT_ACTION_TYPES].sort()).toEqual([...ACTION_TYPES].sort());
  });

  it("conhece as mesmas figuras e explica do mesmo jeito", () => {
    expect(AGENT_FIGURE_FIELDS).toEqual(FIGURE_FIELDS);
    expect(AGENT_FIGURE_ELEMENTS).toEqual(FIGURE_ELEMENTS);
    expect(agentFigureGuide()).toBe(figureGuide());
  });

  it("conhece as mesmas vozes do laboratório de voz", () => {
    expect(AGENT_VOICE_IDS).toEqual(VOICE_IDS);
    expect(AGENT_ATTR_VOICE_LAB).toBe(ATTR_VOICE_LAB);
  });

  it("monta a lousa com o mesmo guia de layout", () => {
    expect(agentBoardLayoutGuide()).toBe(boardLayoutGuide());
  });
});
