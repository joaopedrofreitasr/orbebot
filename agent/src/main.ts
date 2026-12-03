import { fileURLToPath } from "node:url";
import {
  type JobContext,
  ServerOptions,
  cli,
  defineAgent,
  inference,
  log,
  voice,
} from "@livekit/agents";
import * as anthropic from "@livekit/agents-plugin-anthropic";
import { BOARD_RPC_TIMEOUT_MS, CALL_BOARD_RPC, createBoardTool } from "./board.js";
import { AGENT_NAME, loadConfig, parseCallMetadata } from "./config.js";
import { callInstructions, greetingInstructions, TIME_UP_INSTRUCTIONS } from "./persona.js";
import { isNoiseTranscript } from "./turns.js";
import { buildUsageRow, insertUsage } from "./usage.js";
import {
  ATTR_VOICE_LAB,
  fallbackVoices,
  speechTotals,
  ttsModelFor,
  ttsOptionsFor,
} from "./voices.js";

/** O Orbe: ignora "falas" que são só ruído (não responde "não entendi" a um som). */
class OrbeAgent extends voice.Agent {
  /** Avisado quando uma fala é ignorada (para o painel de teste). */
  onNoise?: () => void;

  override async onUserTurnCompleted(
    _chatCtx: Parameters<voice.Agent["onUserTurnCompleted"]>[0],
    newMessage: Parameters<voice.Agent["onUserTurnCompleted"]>[1],
  ): Promise<void> {
    if (isNoiseTranscript(newMessage.textContent)) {
      log().info("fala ignorada: parecia ruído");
      this.onNoise?.();
      throw new voice.StopResponse();
    }
  }
}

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

    // Voz: a padrão, ou a escolhida no laboratório de voz (só no link de teste).
    const ttsModel = ttsModelFor(meta.voice, config.ORBE_TTS);
    const tts = new inference.TTS({
      model: ttsModel,
      language: "pt-BR",
      // Mais devagar que o normal: o aluno acompanha a fala e a lousa juntas.
      modelOptions: ttsOptionsFor(ttsModel, config.ORBE_TTS_SPEED),
      fallback: fallbackVoices(config.ORBE_TTS_FALLBACK, config.ORBE_TTS_SPEED),
    });
    let fallbackVoice: string | null = null;
    tts.on("fallback_activated", (ev) => {
      fallbackVoice = `${ev.provider}/${ev.model}`.slice(0, 120);
      logger.warn(`voz reserva ativada (${ev.cause}): ${fallbackVoice}`);
    });
    let turns = 0;
    /** Último problema da aula, em poucas palavras (só para o painel de teste). */
    let lastIssue: string | null = null;

    const session = new voice.AgentSession({
      // Uma explicação pode ter vários trechos na lousa (e uma correção).
      maxToolSteps: 6,
      // Um som curto (respiração, "hum", eco) não interrompe o Orbe: para cortar a
      // fala ou a resposta que ele está preparando, o aluno precisa dizer 2+ palavras.
      // Sem isso, o ruído cancelava a resposta e o Orbe ficava mudo.
      turnHandling: { interruption: { minWords: 2 } },
      stt: new inference.STT({ model: config.ORBE_STT, language: "pt-BR" }),
      // Sem temperature: os modelos Claude 5.x recusam (HTTP 400) parâmetros de amostragem.
      // 1200 tokens: um pedido grande à lousa (figura + contas) não pode ser cortado no meio.
      llm: new anthropic.LLM({ model: config.AI_MODEL_FAST, maxTokens: 1200 }),
      tts,
    });

    // Diagnóstico: só o tipo e a mensagem do erro, nunca o que foi dito.
    session.on(voice.AgentSessionEventTypes.Error, (ev) => {
      const e = ev.error;
      const inner = "error" in e ? e.error : undefined;
      const detail = inner instanceof Error ? inner.message.slice(0, 300) : "erro";
      lastIssue = `erro (${e.type}): ${detail}`.slice(0, 120);
      logger.error(
        `erro na call (${e.type}, recuperável: ${"recoverable" in e ? e.recoverable : "?"}): ${detail}`,
      );
    });
    session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
      logger.info(`estado do Orbe: ${ev.oldState} -> ${ev.newState}`);
      if (ev.newState === "speaking") turns += 1;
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

    // Laboratório de voz: publica os números na sala para o painel de teste.
    if (meta.voice) {
      const voiceId = meta.voice;
      const lab = setInterval(() => {
        const me = ctx.room.localParticipant;
        if (!me) return;
        const speech = speechTotals(session.usage.modelUsage);
        void me
          .setAttributes({
            [ATTR_VOICE_LAB]: JSON.stringify({
              voice: voiceId,
              fallback: fallbackVoice,
              ttsChars: speech.chars,
              ttsSeconds: speech.seconds,
              callSeconds: callSeconds(),
              turns,
              issue: lastIssue,
            }),
          })
          .catch(() => undefined);
      }, 4_000);
      ctx.addShutdownCallback(async () => clearInterval(lab));
    }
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
        fallbackModel: config.AI_MODEL_FAST,
        modelUsage: session.usage.modelUsage,
        durationSeconds: (Date.now() - startedAt) / 1000,
      });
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

    const agent = new OrbeAgent({
      instructions: callInstructions(meta.grade),
      tools: {
        // Lousa: o pedido vai para o navegador do aluno, que confere no servidor e desenha.
        lousa: createBoardTool(async (payload) => {
          const me = ctx.room.localParticipant;
          if (!me) throw new Error("sem conexão com a sala");
          const reply = await me
            .performRpc({
              destinationIdentity: student.identity,
              method: CALL_BOARD_RPC,
              payload,
              responseTimeout: BOARD_RPC_TIMEOUT_MS,
            })
            .catch((err: unknown) => {
              lastIssue = "a lousa não respondeu a tempo";
              throw err;
            });
          if (!reply.includes('"ok":true')) lastIssue = "a lousa recusou um pedido";
          return reply;
        }),
      },
    });
    agent.onNoise = () => {
      lastIssue = "um som foi ignorado (parecia ruído)";
    };

    await session.start({
      agent,
      room: ctx.room,
      // A conversa não é gravada (privacidade de menores).
      record: false,
    });

    // O Orbe abre a aula, de um jeito diferente a cada vez. Um ruído não corta o cumprimento.
    session.generateReply({ instructions: greetingInstructions(), allowInterruptions: false });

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
