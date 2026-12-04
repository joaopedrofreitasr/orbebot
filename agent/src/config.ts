import { z } from "zod";

/**
 * Configuração do agente, lida das variáveis de ambiente (segredos do LiveKit Cloud).
 * LIVEKIT_URL, LIVEKIT_API_KEY e LIVEKIT_API_SECRET são lidas pelo próprio SDK.
 */
const envSchema = z.object({
  // Modelo que conversa na call (decisão do dono do produto, 2026-12-03: Sonnet).
  AI_MODEL_CALL: z
    .string()
    .regex(/^claude-[a-z0-9-]+$/)
    .default("claude-sonnet-5-5"),
  // Voz → texto. Formato "provedor/modelo" do LiveKit Inference.
  ORBE_STT: z.string().min(3).default("deepgram/nova-3"),
  // Texto → voz. Formato "provedor/modelo:voz" do LiveKit Inference.
  ORBE_TTS: z.string().min(3).default("google/gemini-3.8-flash-lite-tts:Charon"),
  // Vozes reserva, se a principal falhar (separadas por vírgula, em ordem).
  // A Cartesia sem voz escolhida ficou muda nos testes; a Inworld (Heitor) respondeu.
  ORBE_TTS_FALLBACK: z
    .string()
    .min(3)
    .default("inworld/inworld-tts-1.5-mini:Heitor,inworld/inworld-tts-2:Heitor"),
  // Velocidade da fala do Orbe (1 = normal). Mais devagar ajuda a acompanhar a lousa.
  ORBE_TTS_SPEED: z.coerce.number().min(0.6).max(1.2).default(0.85),
  ORBE_CALL_MAX_MINUTES: z.coerce.number().int().min(1).max(120).default(20),
  // Para gravar o uso em ai_usage. Sem eles, o agente funciona mas avisa no log.
  SUPABASE_URL: z.url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
});

export type AgentConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  // Variável vazia conta como ausente (usa o padrão).
  const clean = Object.fromEntries(
    Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""),
  );
  return envSchema.parse(clean);
}

/** Nome que o "ingresso" da sala usa para chamar este agente (igual em lib/livekit/token.ts). */
export const AGENT_NAME = "orbe";

/**
 * Privacidade (alunos menores): nada da aula vai para o LiveKit Cloud. Sem áudio,
 * transcrição, traces nem logs da sessão, e com redação ligada (dados pessoais
 * mascarados) caso algo escape.
 */
export const PRIVATE_RECORDING = {
  audio: false,
  traces: false,
  logs: false,
  transcript: false,
  redaction: true,
} as const;

/** Dados que o app coloca no "ingresso" da sala (assinado pelo servidor). Sem dados pessoais. */
export const callMetadataSchema = z.object({
  v: z.literal(1),
  schoolId: z.uuid(),
  grade: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
});

export type CallMetadata = z.infer<typeof callMetadataSchema>;

export function parseCallMetadata(raw: string | undefined): CallMetadata | null {
  if (!raw) return null;
  try {
    const parsed = callMetadataSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
