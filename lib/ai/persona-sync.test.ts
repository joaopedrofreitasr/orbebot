import { describe, expect, it } from "vitest";
import {
  ACTION_TYPES as AGENT_ACTION_TYPES,
  ATTR_LESSON_PLAN as AGENT_ATTR_LESSON_PLAN,
  CALL_LESSON_PREPARE_RPC as AGENT_LESSON_PREPARE_RPC,
  CALL_LESSON_STEP_RPC as AGENT_LESSON_STEP_RPC,
  MAX_PLAN_STEPS as AGENT_MAX_PLAN_STEPS,
  CALL_BOARD_RPC as AGENT_BOARD_RPC,
  FIGURE_ELEMENTS as AGENT_FIGURE_ELEMENTS,
  FIGURE_FIELDS as AGENT_FIGURE_FIELDS,
  boardLayoutGuide as agentBoardLayoutGuide,
  figureGuide as agentFigureGuide,
} from "@/agent/src/board-contract";
import { figureGuide } from "@/components/whiteboard/figure-guide";
import { boardLayoutGuide } from "@/components/whiteboard/layout-guide";
import { FIGURE_ELEMENTS, FIGURE_FIELDS } from "@/components/whiteboard/figures";
import { CATALOG_TITLES as AGENT_CATALOG_TITLES } from "@/agent/src/catalog";
import { ORBE_PERSONA as AGENT_PERSONA } from "@/agent/src/persona";
import { CATALOG_TOPICS } from "@/lib/catalog/topics";
import { estimateCostUsd as agentCost } from "@/agent/src/pricing";
import { ORBE_PERSONA } from "./personas";
import { ACTION_TYPES } from "@/components/whiteboard/schema";
import {
  ATTR_LESSON_PLAN,
  CALL_BOARD_RPC,
  CALL_LESSON_PREPARE_RPC,
  CALL_LESSON_STEP_RPC,
  MAX_PLAN_STEPS,
} from "@/lib/call/board-contract";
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

  it("publica o plano da aula no mesmo atributo e com o mesmo limite", () => {
    expect(AGENT_ATTR_LESSON_PLAN).toBe(ATTR_LESSON_PLAN);
    expect(AGENT_MAX_PLAN_STEPS).toBe(MAX_PLAN_STEPS);
  });

  it("pede a aula com roteiro pelos mesmos métodos", () => {
    expect(AGENT_LESSON_PREPARE_RPC).toBe(CALL_LESSON_PREPARE_RPC);
    expect(AGENT_LESSON_STEP_RPC).toBe(CALL_LESSON_STEP_RPC);
  });

  it("monta a lousa com o mesmo guia de layout", () => {
    expect(agentBoardLayoutGuide()).toBe(boardLayoutGuide());
  });

  it("conhece os mesmos temas das aulas prontas", () => {
    expect([...AGENT_CATALOG_TITLES]).toEqual(CATALOG_TOPICS.map((t) => t.title));
  });
});
