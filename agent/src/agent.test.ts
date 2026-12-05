import { describe, expect, it } from "vitest";
import { loadConfig, parseCallMetadata, PRIVATE_RECORDING } from "./config";
import { callInstructions, ORBE_PERSONA } from "./persona";
import { buildUsageRow } from "./usage";
import { callRequestExtras, callToolChoice, safeToolArgs } from "./claude-request";

const SCHOOL = "7b0a7f9e-3c1d-4e8a-9b2f-1a2b3c4d5e6f";

describe("loadConfig", () => {
  it("usa os padrões quando nada está definido", () => {
    const c = loadConfig({});
    expect(c.AI_MODEL_CALL).toBe("claude-sonnet-5-5");
    expect(c.ORBE_CALL_MAX_MINUTES).toBe(20);
    expect(c.SUPABASE_URL).toBeUndefined();
  });

  it("variável vazia conta como ausente", () => {
    expect(loadConfig({ AI_MODEL_CALL: "  " }).AI_MODEL_CALL).toBe("claude-sonnet-5-5");
  });

  it("recusa modelo fora do padrão", () => {
    expect(() => loadConfig({ AI_MODEL_CALL: "gpt-4" })).toThrow();
  });
});

describe("privacidade da call", () => {
  it("não envia áudio, transcrição, traces nem logs ao LiveKit Cloud e liga a redação", () => {
    expect(PRIVATE_RECORDING).toEqual({
      audio: false,
      traces: false,
      logs: false,
      transcript: false,
      redaction: true,
    });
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
    let waited = false;
    const result = await tool.execute(
      { actions: [{ type: "write", latex: "1 + 1 = 2" }] },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- só waitForPlayout é usado
      { ctx: { waitForPlayout: async () => void (waited = true) } } as any,
    );
    expect(result).toBe(BOARD_UNAVAILABLE);
    // A lousa espera o Orbe terminar a fala anterior antes de desenhar.
    expect(waited).toBe(true);
  });

  it("descreve ao Claude todas as ações da lousa", async () => {
    const { ACTION_TYPES, DESCRIBED_ACTION_TYPES } = await import("./board");
    expect([...DESCRIBED_ACTION_TYPES].sort()).toEqual([...ACTION_TYPES].sort());
  });

  it("entra nas instruções da call", () => {
    expect(callInstructions(1)).toContain('ferramenta "lousa"');
  });
});

describe("fala do Orbe", () => {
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

describe("professor que explica", () => {
  it("explica por completo e não oferece opções de formato", () => {
    const text = callInstructions(2);
    expect(text).toContain("com calma e por completo");
    expect(text).toContain("Nunca ofereça opções de formato");
    expect(text).toContain("Só dê a resposta direta, sem explicação, se o aluno pedir");
    expect(text).not.toContain("no máximo duas frases curtas a cada trecho");
  });
});

describe("cumprimento", () => {
  it("varia o jeito de abrir a aula e respeita a hora do Brasil", async () => {
    const { greetingInstructions, GREETING_STYLES } = await import("./persona");
    // 15h UTC = 12h em São Paulo (tarde); 01h UTC = 22h (noite).
    const tarde = new Date("2026-12-03T15:00:00Z");
    const all = new Set(
      GREETING_STYLES.map((_, i) =>
        greetingInstructions(tarde, () => (i + 0.5) / GREETING_STYLES.length),
      ),
    );
    expect(all.size).toBe(GREETING_STYLES.length);
    expect(greetingInstructions(tarde, () => 0)).toContain("é tarde");
    expect(greetingInstructions(new Date("2026-12-04T01:00:00Z"), () => 0)).toContain("é noite");
    expect(greetingInstructions(tarde, () => 0.99)).toContain("Não use frases prontas");
  });
});

describe("filtro de ruído", () => {
  it("ignora sons soltos e responde a falas de verdade", async () => {
    const { isNoiseTranscript } = await import("./turns");
    for (const t of ["", "  ", "hum", "Hmm...", "ah", "é", "a", "eh, hum", undefined]) {
      expect(isNoiseTranscript(t)).toBe(true);
    }
    for (const t of ["oi", "sim", "não", "2", "me ensina pirâmide", "x ao quadrado"]) {
      expect(isNoiseTranscript(t)).toBe(false);
    }
  });
});

describe("explicação direta", () => {
  it("ensina sem perguntas na explicação e usa perguntas só nos exemplos", () => {
    const text = callInstructions(1);
    expect(text).toContain("ensine sem fazer perguntas ao aluno no meio do raciocínio");
    expect(text).toContain("Nos exemplos e exercícios, aí sim, use o método socrático");
    expect(text).not.toContain("Termine quase sempre com uma pergunta");
  });
});

describe("fala mais devagar", () => {
  it("passa a velocidade no formato de cada fornecedor", async () => {
    const { ttsOptionsFor, fallbackVoices } = await import("./voices");
    expect(ttsOptionsFor("inworld/inworld-tts-2:Heitor", 0.85)).toEqual({ speaking_rate: 0.85 });
    expect(ttsOptionsFor("xai/tts-1:Rex", 0.85)).toEqual({ speed: 0.85 });
    expect(ttsOptionsFor("google/gemini-3.8-flash-lite-tts:Charon", 0.85)).toHaveProperty("style");
    expect(ttsOptionsFor("outro/modelo", 0.85)).toEqual({});
    expect(fallbackVoices("inworld/inworld-tts-1.5-mini:Heitor, cartesia/sonic-3", 0.9)).toEqual([
      {
        model: "inworld/inworld-tts-1.5-mini",
        voice: "Heitor",
        extraKwargs: { speaking_rate: 0.9 },
      },
      { model: "cartesia/sonic-3", voice: "", extraKwargs: {} },
    ]);
  });

  it("a ferramenta da lousa conhece as ações do layout do design", async () => {
    const { DESCRIBED_ACTION_TYPES } = await import("./board");
    expect(DESCRIBED_ACTION_TYPES).toEqual(expect.arrayContaining(["title", "text", "example"]));
  });
});

describe("pedido ao Claude na call (Orbe mudo)", () => {
  it("desliga o pensamento do jeito que cada modelo aceita", () => {
    // Sonnet 5.5 recusa "disabled" (HTTP 400); o Haiku 5.5 recusa "between_tools".
    expect(callRequestExtras("claude-sonnet-5-5")).toEqual({ thinking: { type: "between_tools" } });
    expect(callRequestExtras("claude-haiku-5-5")).toEqual({ thinking: { type: "disabled" } });
  });

  it("mantém as ferramentas com tool_choice none e uma lousa por vez", () => {
    expect(callToolChoice("none")).toEqual({ type: "none" });
    expect(callToolChoice(undefined)).toEqual({ type: "auto", disable_parallel_tool_use: true });
    expect(callToolChoice("auto")).toEqual({ type: "auto", disable_parallel_tool_use: true });
  });

  it("troca argumentos cortados da lousa por {}", () => {
    expect(safeToolArgs('{"actions":[')).toBe("{}");
    expect(safeToolArgs("")).toBe("{}");
    expect(safeToolArgs("[1]")).toBe("{}");
    expect(safeToolArgs('{"actions":[]}')).toBe('{"actions":[]}');
  });

  it("o Orbe fala antes de chamar a lousa", () => {
    const prompt = callInstructions(1);
    expect(prompt).toContain("frase curta de abertura");
    expect(prompt).not.toContain("sem falar nada antes");
  });
});

describe("plano da aula", () => {
  it("guarda os passos e move o passo atual", async () => {
    const { mergeLessonPlan } = await import("./board");
    const first = mergeLessonPlan(null, { steps: [" Forma geral ", "Bhaskara", ""], current: 0 });
    expect(first).toEqual({ steps: ["Forma geral", "Bhaskara"], current: 0 });
    expect(mergeLessonPlan(first, { current: 1 })).toEqual({
      steps: ["Forma geral", "Bhaskara"],
      current: 1,
    });
    // Índice fora da lista fica no último passo; sem passos não há plano.
    expect(mergeLessonPlan(first, { current: 9 })?.current).toBe(1);
    expect(mergeLessonPlan(null, { current: 0 })).toBeNull();
    expect(mergeLessonPlan(null, { steps: Array(9).fill("a"), current: 0 })?.steps).toHaveLength(6);
  });

  it("o Orbe é instruído a mandar o plano", () => {
    expect(callInstructions(2)).toContain('mande "plan"');
  });
});

describe("lousa tolerante a deslizes do modelo", () => {
  it('tira {"type":"plan"} de actions e usa como plano (caso visto nos registros)', async () => {
    const { normalizeBoardArgs } = await import("./board");
    const r = normalizeBoardArgs({
      actions: [
        { type: "clear" },
        { type: "title", text: "Equação do 2º grau" },
        { type: "plan", current: 0 },
        { type: "write", latex: "a x^2 + b x + c = 0", emphasis: true },
      ],
      plan: { steps: ["Forma geral", "Bhaskara"], current: 0 },
      check: { variable: "x", solutions: [], values: [] },
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.args?.actions.map((a) => a.type)).toEqual(["clear", "title", "write"]);
    expect(r.plan).toEqual({ steps: ["Forma geral", "Bhaskara"], current: 0 });
  });

  it("aceita plano só dentro de actions, actions em texto e descarta tipo desconhecido", async () => {
    const { normalizeBoardArgs } = await import("./board");
    const r = normalizeBoardArgs({
      actions: JSON.stringify([
        { type: "plan", steps: ["A", "B"], current: 1 },
        { type: "foo" },
        { type: "clear" },
      ]),
    });
    expect(r).toMatchObject({
      ok: true,
      args: { actions: [{ type: "clear" }] },
      plan: { steps: ["A", "B"], current: 1 },
      dropped: ["foo"],
      cut: 0,
    });
  });

  it("recusa ação conhecida com campo errado, com motivo curto", async () => {
    const { normalizeBoardArgs } = await import("./board");
    const r = normalizeBoardArgs({ actions: [{ type: "write" }] });
    expect(r).toEqual({ ok: false, error: 'ação 1 ("write") com campos errados ou faltando.' });
  });
});

describe("lousa no ritmo da fala", () => {
  it("aula inteira num pedido só: aparece a primeira parte e o resto fica para depois", async () => {
    const { normalizeBoardArgs, MAX_ACTIONS_PER_CALL } = await import("./board");
    const lines = Array.from({ length: 9 }, (_, i) => ({ type: "write", latex: `x = ${i}` }));
    const r = normalizeBoardArgs({ actions: lines });
    expect(r.ok && r.args?.actions).toHaveLength(MAX_ACTIONS_PER_CALL);
    expect(r.ok && r.cut).toBe(9 - MAX_ACTIONS_PER_CALL);
  });

  it("diz qual é o próximo passo do plano (ou que falta o resto)", async () => {
    const { nextHint } = await import("./board");
    const plan = { steps: ["Forma geral", "Bhaskara", "Exemplo resolvido"], current: 0 };
    expect(nextHint(0, plan)).toContain('"Bhaskara"');
    expect(nextHint(0, plan)).toContain('"current": 1');
    expect(nextHint(0, { ...plan, current: 2 })).toContain("último passo");
    expect(nextHint(4, plan)).toContain("faltaram 4");
    expect(nextHint(0, null)).toBe("");
  });

  it("depois de escrever, explica só o que apareceu", async () => {
    const { describeBoardResult } = await import("./board");
    const msg = describeBoardResult('{"ok":true}', "PRÓXIMO");
    expect(msg).toContain("só o que acabou de aparecer");
    expect(msg).toContain("PRÓXIMO");
  });

  it("o Orbe é instruído a nunca mandar a aula inteira de uma vez", () => {
    expect(callInstructions(1)).toContain("Nunca mande a aula inteira de uma vez");
  });
});

describe("aula com roteiro", () => {
  async function setup(steps: string[], interruptAt = -1) {
    const { ScriptedLesson } = await import("./lesson");
    const drawn: number[] = [];
    const spoken: string[] = [];
    const lesson = new ScriptedLesson(
      async (method, payload) => {
        if (method === "orbe.aula.preparar") {
          return JSON.stringify({
            ok: true,
            title: "Pitágoras",
            plan: ["A", "B"],
            steps: steps.length,
          });
        }
        const { index } = JSON.parse(payload) as { index: number };
        drawn.push(index);
        return JSON.stringify({ ok: true, say: steps[index] });
      },
      async (text) => {
        spoken.push(text);
        return { interrupted: spoken.length - 1 === interruptAt };
      },
    );
    return { lesson, drawn, spoken };
  }

  it("prepara e apresenta os passos em ordem: lousa do passo e fala do passo juntas", async () => {
    const { lesson, drawn, spoken } = await setup(["um", "dois", "três"]);
    expect(await lesson.prepare("Pitágoras")).toContain("Aula pronta");
    expect(lesson.pendingStart).toBe(true);
    await lesson.play();
    expect(drawn).toEqual([0, 1, 2]);
    expect(spoken).toEqual(["um", "dois", "três"]);
    expect(lesson.active).toBe(false);
  });

  it("para quando o aluno interrompe e retoma do passo seguinte", async () => {
    const { lesson, spoken } = await setup(["um", "dois", "três"], 1);
    await lesson.prepare("Pitágoras");
    await lesson.play();
    expect(spoken).toEqual(["um", "dois"]);
    expect(lesson.resume()).toContain("volta sozinha");
    await lesson.play();
    expect(spoken).toEqual(["um", "dois", "três"]);
    expect(lesson.resume()).toContain("Não há aula");
  });

  it("tema fora de matemática e falha do navegador viram instrução clara ao Orbe", async () => {
    const { ScriptedLesson } = await import("./lesson");
    const off = new ScriptedLesson(
      async () => JSON.stringify({ ok: false, reason: "off_topic", message: "Só matemática." }),
      async () => ({ interrupted: false }),
    );
    expect(await off.prepare("futebol")).toContain("não é de matemática");
    const down = new ScriptedLesson(
      async () => {
        throw new Error("timeout");
      },
      async () => ({ interrupted: false }),
    );
    expect(await down.prepare("Pitágoras")).toContain("Não consegui preparar");
    expect(down.active).toBe(false);
  });

  it("o Orbe é instruído a preparar a aula em vez de improvisar", () => {
    expect(callInstructions(1)).toContain('chame "preparar_aula"');
    expect(callInstructions(1)).toContain('"continuar_aula"');
  });
});
