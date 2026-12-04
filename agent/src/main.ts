import { fileURLToPath } from "node:url";
import {
  type JobContext,
  ServerOptions,
  cli,
  defineAgent,
  inference,
  log,
  telemetry,
  voice,
} from "@livekit/agents";
import * as anthropic from "@livekit/agents-plugin-anthropic";
import {
  ATTR_LESSON_PLAN,
  BOARD_RPC_TIMEOUT_MS,
  CALL_BOARD_RPC,
  createBoardTool,
  mergeLessonPlan,
} from "./board.js";
import { callRequestExtras, callToolChoice, safeToolArgs } from "./claude-request.js";
import { AGENT_NAME, loadConfig, parseCallMetadata, PRIVATE_RECORDING } from "./config.js";
import { callInstructions, greetingInstructions, TIME_UP_INSTRUCTIONS } from "./persona.js";
import { isNoiseTranscript } from "./turns.js";
import { createLessonTools, ScriptedLesson } from "./lesson.js";
import { buildUsageRow, insertUsage } from "./usage.js";
import { fallbackVoices, speechTotals, ttsOptionsFor } from "./voices.js";

// Telemetria sem o conteúdo da conversa (falas, instruções, argumentos de ferramentas).
telemetry.genAI.setCaptureContent(false);

/** O Orbe: ignora "falas" que são só ruído (não responde "não entendi" a um som). */
class OrbeAgent extends voice.Agent {
  override async onUserTurnCompleted(
    _chatCtx: Parameters<voice.Agent["onUserTurnCompleted"]>[0],
    newMessage: Parameters<voice.Agent["onUserTurnCompleted"]>[1],
  ): Promise<void> {
    if (isNoiseTranscript(newMessage.textContent)) {
      log().info("fala ignorada: parecia ruído");
      throw new voice.StopResponse();
    }
  }
}

/**
 * O Claude da call, com os ajustes de claude-request.ts: sem "pensamento" (a API
 * recusava a volta da lousa), ferramentas sempre no pedido e histórico sempre válido.
 */
class OrbeLLM extends anthropic.LLM {
  override chat(params: Parameters<anthropic.LLM["chat"]>[0]) {
    const { toolChoice, extraKwargs, ...rest } = params;
    return super.chat({
      ...rest,
      // O tool_choice vai pronto nos extras (o plugin não o sobrescreve sem toolChoice).
      extraKwargs: {
        ...extraKwargs,
        ...callRequestExtras(this.model),
        tool_choice: callToolChoice(toolChoice),
      },
    });
  }

  protected override _buildAnthropicContext(
    chatCtx: Parameters<anthropic.LLM["chat"]>[0]["chatCtx"],
  ) {
    for (const item of chatCtx.items) {
      if (item.type === "function_call") item.args = safeToolArgs(item.args);
    }
    return super._buildAnthropicContext(chatCtx);
  }
}

/** Dito quando o Claude falha, para o aluno nunca ficar no vácuo. */
const RECOVERY_LINE = "Opa, me enrolei aqui por um instante. Pode repetir o seu pedido, por favor?";

export default defineAgent({
  entry: async (ctx: JobContext) => {
    const logger = log();
    const config = loadConfig();

    await ctx.connect();
    const student = await ctx.waitForParticipant();
    const meta = parseCallMetadata(student.metadata);
    if (!meta) {
      // Ingresso sem os dados do servidor: não é um aluno do app. Sai da sala.
      logger.warn("call recusada: metadados ausentes ou inválidos");
      ctx.shutdown("metadados inválidos");
      return;
    }

    // Voz do Orbe (Gemini por padrão), com vozes reserva se ela falhar.
    const tts = new inference.TTS({
      model: config.ORBE_TTS,
      language: "pt-BR",
      // Mais devagar que o normal: o aluno acompanha a fala e a lousa juntas.
      modelOptions: ttsOptionsFor(config.ORBE_TTS, config.ORBE_TTS_SPEED),
      fallback: fallbackVoices(config.ORBE_TTS_FALLBACK, config.ORBE_TTS_SPEED),
    });
    tts.on("fallback_activated", (ev) => {
      logger.warn(`voz reserva ativada (${ev.cause}): ${ev.provider}/${ev.model}`.slice(0, 200));
    });
    let turns = 0;

    const session = new voice.AgentSession({
      // Uma explicação tem vários trechos na lousa, um de cada vez (e alguma correção).
      maxToolSteps: 14,
      // Um som curto (respiração, "hum", eco) não interrompe o Orbe: para cortar a
      // fala ou a resposta que ele está preparando, o aluno precisa dizer 2+ palavras.
      // Sem isso, o ruído cancelava a resposta e o Orbe ficava mudo.
      turnHandling: { interruption: { minWords: 2 } },
      stt: new inference.STT({ model: config.ORBE_STT, language: "pt-BR" }),
      // Sem temperature: os modelos Claude 5.x recusam (HTTP 400) parâmetros de amostragem.
      // 2000 tokens: um pedido grande à lousa (figura + contas) não pode ser cortado no meio.
      // parallelToolCalls indefinido: o tool_choice é montado em OrbeLLM.
      llm: new OrbeLLM({
        model: config.AI_MODEL_CALL,
        maxTokens: 2000,
        parallelToolCalls: undefined,
      }),
      tts,
    });

    // Se o Claude falhar, o Orbe avisa em voz (no máximo a cada 15 s) em vez de ficar mudo.
    let lastRecoveryAt = 0;
    const sayRecovery = () => {
      if (Date.now() - lastRecoveryAt < 15_000) return;
      lastRecoveryAt = Date.now();
      try {
        session.say(RECOVERY_LINE, { allowInterruptions: true, addToChatCtx: false });
      } catch {
        // Sessão encerrando: nada a dizer.
      }
    };

    // Diagnóstico: só o tipo e a mensagem do erro, nunca o que foi dito.
    session.on(voice.AgentSessionEventTypes.Error, (ev) => {
      const e = ev.error;
      if (e.type === "llm_error") sayRecovery();
      const inner = "error" in e ? e.error : undefined;
      const detail = inner instanceof Error ? inner.message.slice(0, 300) : "erro";
      logger.error(
        `erro na call (${e.type}, recuperável: ${"recoverable" in e ? e.recoverable : "?"}): ${detail}`,
      );
    });
    // Aula com roteiro: o agente apresenta passo a passo (lousa e fala juntas).
    const lesson = new ScriptedLesson(
      async (method, payload, timeoutMs) => {
        const me = ctx.room.localParticipant;
        if (!me) throw new Error("sem conexão com a sala");
        return me.performRpc({
          destinationIdentity: student.identity,
          method,
          payload,
          responseTimeout: timeoutMs,
        });
      },
      async (text) => {
        const handle = session.say(text, { allowInterruptions: true });
        await handle.waitForPlayout();
        return { interrupted: handle.interrupted };
      },
      (issue) => logger.warn(`aula com roteiro: ${issue}`),
      (text) => {
        // Sem esperar: estamos dentro da ferramenta preparar_aula.
        session.say(text, { allowInterruptions: true });
      },
    );
    ctx.addShutdownCallback(async () => {
      lesson.stopped = true;
    });

    session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
      logger.info(`estado do Orbe: ${ev.oldState} -> ${ev.newState}`);
      if (ev.newState === "speaking") turns += 1;
      // Depois da frase "vamos lá" (ou da resposta a uma dúvida), a aula começa/continua.
      if (ev.newState === "listening" && lesson.pendingStart) {
        void lesson.play().catch(() => undefined);
      }
    });

    const startedAt = Date.now();
    const callSeconds = () => Math.round((Date.now() - startedAt) / 1000);

    // Quanto o Orbe falou (para comparar vozes e o tamanho das falas). Só números.
    const logSpeech = () => {
      const speech = speechTotals(session.usage.modelUsage);
      logger.info(
        `fala do Orbe: ${speech.chars} caracteres, ${speech.seconds}s de voz em ${callSeconds()}s de aula, ${turns} falas`,
      );
    };
    ctx.addShutdownCallback(async () => logSpeech());

    let usageSaved = false;
    const saveUsage = async () => {
      if (usageSaved) return;
      usageSaved = true;
      if (!config.SUPABASE_URL || !config.SUPABASE_SERVICE_ROLE_KEY) {
        logger.warn("uso da call não gravado: faltam SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY");
        return;
      }
      const row = buildUsageRow({
        userId: student.identity,
        schoolId: meta.schoolId,
        fallbackModel: config.AI_MODEL_CALL,
        modelUsage: session.usage.modelUsage,
        durationSeconds: (Date.now() - startedAt) / 1000,
      });
      // Só números: para medir o custo real da call.
      logger.info(
        `custo da call: US$ ${row.cost_usd.toFixed(4)}, ${Math.round(row.audio_seconds)} s, ${row.input_tokens} in, ${row.cache_read_tokens} cache, ${row.output_tokens} out`,
      );
      try {
        await insertUsage(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, row);
      } catch (err) {
        // Nunca logar o conteúdo da conversa: só o tipo do erro.
        logger.error(
          `falha ao gravar o uso da call: ${err instanceof Error ? err.message : "erro"}`,
        );
      }
    };
    ctx.addShutdownCallback(saveUsage);

    // Plano da aula: publicado num atributo da sala; a tela mostra ao lado da lousa.
    let plan: ReturnType<typeof mergeLessonPlan> = null;
    const publishPlan = (update: Parameters<typeof mergeLessonPlan>[1]) => {
      plan = mergeLessonPlan(plan, update);
      const me = ctx.room.localParticipant;
      if (!plan || !me) return;
      void me.setAttributes({ [ATTR_LESSON_PLAN]: JSON.stringify(plan) }).catch(() => undefined);
    };

    const agent = new OrbeAgent({
      instructions: callInstructions(meta.grade),
      tools: {
        ...createLessonTools(lesson),
        // Lousa: o pedido vai para o navegador do aluno, que confere no servidor e desenha.
        lousa: createBoardTool(
          async (payload) => {
            const me = ctx.room.localParticipant;
            if (!me) throw new Error("sem conexão com a sala");
            return me.performRpc({
              destinationIdentity: student.identity,
              method: CALL_BOARD_RPC,
              payload,
              responseTimeout: BOARD_RPC_TIMEOUT_MS,
            });
          },
          { onPlan: publishPlan, current: () => plan },
        ),
      },
    });

    await session.start({
      agent,
      room: ctx.room,
      // A conversa não é gravada nem enviada ao LiveKit Cloud (privacidade de menores).
      record: PRIVATE_RECORDING,
    });

    // O Orbe abre a aula, de um jeito diferente a cada vez. Um ruído não corta o
    // cumprimento (precisa de 2+ palavras, ver turnHandling). Ele pode ser interrompido:
    // sem isso, uma mensagem escrita durante o cumprimento dava erro e se perdia.
    session.generateReply({ instructions: greetingInstructions() });

    // Tempo máximo da aula (protege o orçamento): despede-se e encerra.
    const timer = setTimeout(() => {
      void (async () => {
        try {
          await session.generateReply({ instructions: TIME_UP_INSTRUCTIONS }).waitForPlayout();
        } finally {
          ctx.shutdown("tempo máximo da aula");
        }
      })();
    }, config.ORBE_CALL_MAX_MINUTES * 60_000);
    ctx.addShutdownCallback(async () => clearTimeout(timer));
  },
});

cli.runApp(new ServerOptions({ agent: fileURLToPath(import.meta.url), agentName: AGENT_NAME }));
