import "server-only";
import { randomUUID } from "node:crypto";
import { AccessToken, RoomAgentDispatch, RoomConfiguration, TrackSource } from "livekit-server-sdk";
import { z } from "zod";
import { ConfigError } from "@/lib/supabase/admin";

/** Nome do agente de voz (igual a AGENT_NAME em agent/src/config.ts). */
export const AGENT_NAME = "orbe";

/** Quanto tempo o ingresso vale para entrar na sala (a aula pode durar mais). */
const TOKEN_TTL = "10m";

const envSchema = z.object({
  LIVEKIT_URL: z.string().regex(/^wss?:\/\//),
  LIVEKIT_API_KEY: z.string().min(3),
  LIVEKIT_API_SECRET: z.string().min(10),
});

/** Credenciais do LiveKit (só no servidor; o segredo nunca vai ao navegador). */
export function getLiveKitEnv() {
  const parsed = envSchema.safeParse({
    LIVEKIT_URL: process.env.LIVEKIT_URL,
    LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
    LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
  });
  if (!parsed.success) {
    throw new ConfigError(
      "LiveKit não configurado: preencha LIVEKIT_URL, LIVEKIT_API_KEY e LIVEKIT_API_SECRET.",
    );
  }
  return parsed.data;
}

export type CallTicketInput = {
  userId: string;
  schoolId: string;
  grade: 1 | 2 | 3 | null;
};

export type CallTicket = { serverUrl: string; token: string };

/**
 * Cria uma sala só para este aluno e o "ingresso" para entrar nela.
 * O ingresso já chama o agente Orbe e leva, assinados pelo servidor, só a
 * escola e o ano do aluno (nada de nome ou e-mail). O aluno só pode publicar
 * o microfone (sem câmera nem tela).
 */
export async function createCallTicket(input: CallTicketInput): Promise<CallTicket> {
  const env = getLiveKitEnv();
  const room = `aula-${randomUUID()}`;

  const at = new AccessToken(env.LIVEKIT_API_KEY, env.LIVEKIT_API_SECRET, {
    identity: input.userId,
    name: "Aluno",
    ttl: TOKEN_TTL,
    metadata: JSON.stringify({ v: 1, schoolId: input.schoolId, grade: input.grade }),
  });
  at.addGrant({
    room,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canSubscribe: true,
    canPublishData: true,
  });
  at.roomConfig = new RoomConfiguration({
    agents: [new RoomAgentDispatch({ agentName: AGENT_NAME })],
  });

  return { serverUrl: env.LIVEKIT_URL, token: await at.toJwt() };
}
