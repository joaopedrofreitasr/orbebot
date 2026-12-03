import { describe, expect, it } from "vitest";
import { loadConfig, parseCallMetadata } from "./config";
import { callInstructions, ORBE_PERSONA } from "./persona";
import { buildUsageRow } from "./usage";

const SCHOOL = "7b0a7f9e-3c1d-4e8a-9b2f-1a2b3c4d5e6f";

describe("loadConfig", () => {
  it("usa os padrões quando nada está definido", () => {
    const c = loadConfig({});
    expect(c.AI_MODEL_FAST).toBe("claude-haiku-5-5");
    expect(c.ORBE_CALL_MAX_MINUTES).toBe(20);
    expect(c.SUPABASE_URL).toBeUndefined();
  });

  it("variável vazia conta como ausente", () => {
    expect(loadConfig({ AI_MODEL_FAST: "  " }).AI_MODEL_FAST).toBe("claude-haiku-5-5");
  });

  it("recusa modelo fora do padrão", () => {
    expect(() => loadConfig({ AI_MODEL_FAST: "gpt-4" })).toThrow();
  });
});

describe("parseCallMetadata", () => {
  it("aceita os metadados do app", () => {
    expect(parseCallMetadata(JSON.stringify({ v: 1, schoolId: SCHOOL, grade: 2 }))).toEqual({
      v: 1,
      schoolId: SCHOOL,
      grade: 2,
    });
  });

  it("recusa ausente, JSON inválido ou campos errados", () => {
    expect(parseCallMetadata(undefined)).toBeNull();
    expect(parseCallMetadata("{")).toBeNull();
    expect(parseCallMetadata(JSON.stringify({ v: 1, schoolId: "x", grade: 2 }))).toBeNull();
    expect(parseCallMetadata(JSON.stringify({ v: 1, schoolId: SCHOOL, grade: 4 }))).toBeNull();
  });
});

describe("callInstructions", () => {
  it("inclui a persona obrigatória e o ano, sem dados pessoais", () => {
    const text = callInstructions(3);
    expect(text).toContain(ORBE_PERSONA);
    expect(text).toContain("3º ano");
  });

  it("funciona sem o ano", () => {
    expect(callInstructions(null)).toContain("não foi informado");
  });
});

describe("buildUsageRow", () => {
  it("separa o cache dos tokens de entrada e soma a duração", () => {
    const row = buildUsageRow({
      userId: "u1",
      schoolId: SCHOOL,
      fallbackModel: "claude-haiku-5-5",
      durationSeconds: 125.6,
      modelUsage: [
        {
          type: "llm_usage",
          model: "claude-haiku-5-5",
          inputTokens: 10_000,
          inputCachedTokens: 6_000,
          inputCacheCreationTokens: 1_000,
          outputTokens: 2_000,
        },
        { type: "tts_usage", model: "voz" },
      ],
    });
    expect(row).toMatchObject({
      feature: "call",
      model: "claude-haiku-5-5",
      input_tokens: 3_000,
      cache_read_tokens: 6_000,
      cache_write_tokens: 1_000,
      output_tokens: 2_000,
      audio_seconds: 126,
    });
    expect(row.cost_usd).toBeGreaterThan(0);
  });

  it("call sem fala do Claude ainda registra a duração", () => {
    const row = buildUsageRow({
      userId: "u1",
      schoolId: SCHOOL,
      fallbackModel: "claude-haiku-5-5",
      durationSeconds: 30,
      modelUsage: [],
    });
    expect(row).toMatchObject({ model: "claude-haiku-5-5", input_tokens: 0, audio_seconds: 30 });
  });
});

describe("ferramenta lousa", () => {
  it("descreve as ações como um anyOf no JSON Schema enviado ao Claude", async () => {
    const { llm } = await import("@livekit/agents");
    const { boardToolParameters } = await import("./board");
    const schema = JSON.stringify(llm.toJsonSchema(boardToolParameters, false));
    expect(schema).toContain('"anyOf"');
    expect(schema).toContain('"write"');
    expect(schema).toContain('"triangle"');
  });

  it("traduz a resposta do navegador para o Claude", async () => {
    const { describeBoardResult, BOARD_UNAVAILABLE } = await import("./board");
    expect(describeBoardResult('{"ok":true}')).toMatch(/lousa/);
    const refused = describeBoardResult(
      '{"ok":false,"errors":["a conta desta linha não confere"]}',
    );
    expect(refused).toMatch(/recusou/);
    expect(refused).toMatch(/não confere/);
    expect(describeBoardResult("lixo")).toBe(BOARD_UNAVAILABLE);
    expect(describeBoardResult('{"ok":"talvez"}')).toBe(BOARD_UNAVAILABLE);
  });

  it("vira 'indisponível' quando o RPC falha", async () => {
    const { createBoardTool, BOARD_UNAVAILABLE } = await import("./board");
    const tool = createBoardTool(async () => {
      throw new Error("timeout");
    });
    const result = await tool.execute(
      { actions: [{ type: "write", latex: "1 + 1 = 2" }] },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- contexto da execução não é usado
      {} as any,
    );
    expect(result).toBe(BOARD_UNAVAILABLE);
  });

  it("descreve ao Claude todas as ações da lousa", async () => {
    const { ACTION_TYPES, DESCRIBED_ACTION_TYPES } = await import("./board");
    expect([...DESCRIBED_ACTION_TYPES].sort()).toEqual([...ACTION_TYPES].sort());
  });

  it("entra nas instruções da call", () => {
    expect(callInstructions(1)).toContain('ferramenta "lousa"');
  });
});

describe("laboratório de voz", () => {
  it("escolhe o modelo da voz e cai no padrão sem escolha", async () => {
    const { ttsModelFor, VOICE_IDS } = await import("./voices");
    expect(ttsModelFor(undefined, "padrao")).toBe("padrao");
    expect(ttsModelFor("atual", "padrao")).toBe("padrao");
    for (const id of VOICE_IDS.filter((v) => v !== "atual")) {
      expect(ttsModelFor(id, "padrao")).toMatch(/^[a-z]+\/[\w.-]+(:\w+)?$/);
    }
  });

  it("soma só a fala do Orbe (caracteres e segundos)", async () => {
    const { speechTotals } = await import("./voices");
    expect(
      speechTotals([
        { type: "tts_usage", charactersCount: 300, audioDurationMs: 20_000 },
        { type: "tts_usage", charactersCount: 100, audioDurationMs: 6_550 },
        { type: "stt_usage", audioDurationMs: 90_000 },
        { type: "llm_usage" },
      ]),
    ).toEqual({ chars: 400, seconds: 26.6 });
    expect(speechTotals([])).toEqual({ chars: 0, seconds: 0 });
  });
});

describe("falas curtas", () => {
  it("pede no máximo duas frases e para de repetir a lousa", () => {
    const text = callInstructions(2);
    expect(text).toContain("no máximo duas frases curtas");
    expect(text).toContain("Nunca repita em voz o que já está escrito");
  });
});
