import { llm } from "@livekit/agents";
import { z } from "zod";
import { CALL_LESSON_PREPARE_RPC, CALL_LESSON_STEP_RPC } from "./board-contract.js";
import { EncouragementDeck, withEncouragement } from "./encouragement.js";

/**
 * Aula com roteiro. Quando o aluno pede um conteúdo, o Orbe chama
 * "preparar_aula": o navegador busca o roteiro (Sonnet, conferido com mathjs,
 * com cache) e responde com o plano. Depois o agente apresenta um passo por vez:
 * pede ao navegador o passo i (a lousa desenha o passo i, depois de terminar o
 * anterior) e fala a frase dele. A fala e a lousa andam juntas porque é o
 * programa que avança, não o modelo.
 *
 * Se o aluno interromper, o Claude responde e chama "continuar_aula" para retomar.
 */

/** Gerar um roteiro novo pode levar mais de um minuto (com uma nova tentativa). */
export const LESSON_PREPARE_TIMEOUT_MS = 170_000;
/** O passo só começa quando a lousa termina o anterior. */
export const LESSON_STEP_TIMEOUT_MS = 60_000;

const prepareReplySchema = z.union([
  z.object({
    ok: z.literal(true),
    title: z.string(),
    plan: z.array(z.string()),
    steps: z.number().int().min(1),
  }),
  z.object({
    ok: z.literal(false),
    reason: z.string(),
    message: z.string(),
    code: z.string().optional(),
  }),
]);

const stepReplySchema = z.union([
  z.object({ ok: z.literal(true), say: z.string() }),
  z.object({ ok: z.literal(false) }),
]);

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export type LessonRpc = (method: string, payload: string, timeoutMs: number) => Promise<string>;

/** Como o agente fala uma frase e sabe se o aluno interrompeu. */
export type Speak = (text: string) => Promise<{ interrupted: boolean }>;

export class ScriptedLesson {
  title = "";
  total = 0;
  next = 0;
  playing = false;
  /** Começar a apresentar quando o Orbe terminar a fala atual. */
  pendingStart = false;
  /** Para a apresentação (aula encerrada). */
  stopped = false;

  constructor(
    private readonly rpc: LessonRpc,
    private readonly speak: Speak,
    /** Registra falhas só com códigos (nunca o que foi dito). */
    private readonly report: (issue: string) => void = () => undefined,
    /** Fala uma frase sem esperar acabar (incentivo enquanto a aula é preparada). */
    private readonly sayNow: (text: string) => void = () => undefined,
    private readonly deck = new EncouragementDeck(),
  ) {}

  get active(): boolean {
    return this.total > 0 && this.next < this.total;
  }

  /** Busca o roteiro no navegador. Devolve o texto para o Claude. */
  async prepare(topic: string): Promise<string> {
    let raw: string;
    try {
      // Enquanto o roteiro é gerado, o Orbe fala frases de incentivo.
      raw = await withEncouragement(
        this.rpc(
          CALL_LESSON_PREPARE_RPC,
          JSON.stringify({ topic: topic.trim().slice(0, 200) }),
          LESSON_PREPARE_TIMEOUT_MS,
        ),
        this.sayNow,
        this.deck,
      );
    } catch (err) {
      const code = (err as { code?: unknown }).code;
      this.report(`preparar: falha no RPC (${typeof code === "number" ? code : "?"})`);
      return "Não consegui preparar a aula agora. Peça desculpas em uma frase e explique o conteúdo você mesmo, usando a ferramenta lousa.";
    }
    const reply = prepareReplySchema.safeParse(parseJson(raw));
    if (!reply.success) {
      this.report("preparar: resposta inválida do navegador");
      return "Não consegui preparar a aula agora. Peça desculpas em uma frase e explique o conteúdo você mesmo, usando a ferramenta lousa.";
    }
    if (!reply.data.ok) {
      this.report(`preparar: ${reply.data.reason} (${reply.data.code ?? "?"})`);
      if (reply.data.reason === "off_topic") {
        return `Esse tema não é de matemática. Diga isso com gentileza e convide o aluno a escolher um tema de matemática. (${reply.data.message})`;
      }
      return `Não consegui preparar a aula: ${reply.data.message} Diga isso em uma frase e explique o conteúdo você mesmo, usando a ferramenta lousa.`;
    }
    this.title = reply.data.title;
    this.total = reply.data.steps;
    this.next = 0;
    this.pendingStart = true;
    return `Aula pronta: "${reply.data.title}" (plano: ${reply.data.plan.join(", ")}). Diga só uma frase curta e animada de que vão começar (ex.: "Pronto, vamos lá!"), sem repetir incentivos que você já falou. Não explique nada agora: a aula começa sozinha logo depois da sua frase, com a lousa e a fala juntas.`;
  }

  /** Retomar depois de uma dúvida. Devolve o texto para o Claude. */
  resume(): string {
    if (!this.active) {
      return "Não há aula com roteiro em andamento. Se o aluno quiser aprender um conteúdo, chame preparar_aula.";
    }
    this.pendingStart = true;
    return 'A aula volta sozinha logo depois da sua próxima frase. Diga só uma frase curta de transição (ex.: "Voltando para a lousa.").';
  }

  /** Apresenta os passos, um de cada vez, até o fim ou até o aluno interromper. */
  async play(): Promise<void> {
    if (this.playing || !this.active || this.stopped) return;
    this.playing = true;
    this.pendingStart = false;
    try {
      while (this.active && !this.stopped) {
        const index = this.next;
        let raw: string;
        try {
          raw = await this.rpc(
            CALL_LESSON_STEP_RPC,
            JSON.stringify({ index }),
            LESSON_STEP_TIMEOUT_MS,
          );
        } catch {
          return; // navegador fora do ar: o Claude segue a conversa
        }
        const reply = stepReplySchema.safeParse(parseJson(raw));
        this.next = index + 1;
        if (!reply.success || !reply.data.ok) continue;
        if (!reply.data.say.trim()) continue;
        const { interrupted } = await this.speak(reply.data.say);
        // Interrompido: o Claude responde à dúvida e chama continuar_aula para retomar.
        if (interrupted) return;
      }
    } finally {
      this.playing = false;
    }
  }
}

/** Ferramentas da aula com roteiro. */
export function createLessonTools(lesson: ScriptedLesson) {
  return {
    preparar_aula: llm.tool({
      description:
        "Prepara e apresenta uma aula completa sobre um conteúdo de matemática: plano, lousa e explicação, com as contas conferidas. Use sempre que o aluno pedir para aprender, entender ou revisar um conteúdo. Antes de chamar, diga uma frase curta avisando que vai preparar a aula.",
      parameters: z.object({
        tema: z
          .string()
          .describe(
            'Tema da aula. Se for um dos temas de "Aulas prontas", o título exatamente como está na lista; senão, curto e claro (ex.: "Teorema de Pitágoras").',
          ),
      }),
      execute: async ({ tema }: { tema: string }, { ctx }) => {
        await ctx.waitForPlayout().catch(() => undefined);
        return lesson.prepare(tema);
      },
    }),
    continuar_aula: llm.tool({
      description:
        "Retoma a aula com roteiro do ponto em que parou, depois de você responder a uma dúvida do aluno.",
      parameters: z.object({}),
      execute: async () => lesson.resume(),
    }),
  };
}
