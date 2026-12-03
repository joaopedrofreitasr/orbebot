"use client";

import {
  type Participant,
  type RemoteTrack,
  Room,
  RoomEvent,
  Track,
  type TextStreamReader,
} from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  ATTR_LESSON_PLAN,
  CALL_BOARD_RPC,
  CALL_LESSON_PREPARE_RPC,
  CALL_LESSON_STEP_RPC,
  type LessonPlan,
  parseLessonPlan,
} from "@/lib/call/board-contract";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.call;

/** Mesmos nomes que o LiveKit Agents usa (constants.ts do SDK). */
const TOPIC_TRANSCRIPTION = "lk.transcription";
const TOPIC_CHAT = "lk.chat";
const ATTR_AGENT_STATE = "lk.agent.state";
const ATTR_SEGMENT_ID = "lk.segment_id";
const ATTR_FINAL = "lk.transcription_final";

/** Quanto esperar o Orbe entrar na sala antes de avisar o aluno. */
const AGENT_JOIN_TIMEOUT_MS = 25_000;

export type AgentState = "connecting" | "listening" | "thinking" | "speaking";

export type CallStatus =
  | { name: "idle" }
  | { name: "connecting" }
  | { name: "live" }
  | { name: "ended" }
  | { name: "error"; message: string; canRetry: boolean };

export type Line = { id: string; who: "orbe" | "aluno"; text: string; final: boolean };

const ticketSchema = z.object({ serverUrl: z.string().regex(/^wss?:\/\//), token: z.string() });
const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

function agentStateOf(p: Participant): AgentState {
  const s = p.attributes[ATTR_AGENT_STATE];
  return s === "listening" || s === "thinking" || s === "speaking" ? s : "connecting";
}

async function fetchTicket(): Promise<z.infer<typeof ticketSchema>> {
  let body: unknown;
  try {
    const res = await fetch("/api/orbe/call", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    body = await res.json();
  } catch {
    throw new CallError(t.errors.network, true);
  }
  const ticket = ticketSchema.safeParse(body);
  if (ticket.success) return ticket.data;
  const err = errorSchema.safeParse(body);
  if (err.success) {
    const code = err.data.error.code;
    throw new CallError(
      code === "not_configured" ? t.errors.notConfigured : err.data.error.message,
      code !== "limit_reached" && code !== "not_configured",
    );
  }
  throw new CallError(t.errors.failed, true);
}

class CallError extends Error {
  constructor(
    message: string,
    readonly canRetry: boolean,
  ) {
    super(message);
  }
}

/**
 * Aula por voz com o agente Orbe (LiveKit): entra na sala, liga o microfone,
 * toca a voz do Orbe e mostra as legendas das duas falas.
 */
export function useOrbeCall({
  onBoardRequest,
  onLessonPrepare,
  onLessonStep,
  onStart,
}: {
  /** Pedido do Orbe para escrever na lousa (RPC). Devolve a resposta em JSON. */
  onBoardRequest?: (payload: string) => Promise<string>;
  /** Aula com roteiro: preparar (buscar o roteiro) e mostrar um passo. */
  onLessonPrepare?: (payload: string) => Promise<string>;
  onLessonStep?: (payload: string) => Promise<string>;
  /** Chamado ao começar uma aula nova (ex.: limpar a lousa). */
  onStart?: () => void;
} = {}) {
  const [status, setStatus] = useState<CallStatus>({ name: "idle" });
  const [agentState, setAgentState] = useState<AgentState>("connecting");
  const [lines, setLines] = useState<Line[]>([]);
  const [micOn, setMicOn] = useState(true);
  /** Plano da aula que o Orbe publica (passos e passo atual). */
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const roomRef = useRef<Room | null>(null);
  // Elementos <audio> da voz do Orbe: ficam num contêiner oculto, fora da árvore do React.
  const audioBox = useRef<HTMLDivElement | null>(null);
  const joinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlers = useRef({ onBoardRequest, onLessonPrepare, onLessonStep, onStart });
  useEffect(() => {
    handlers.current = { onBoardRequest, onLessonPrepare, onLessonStep, onStart };
  }, [onBoardRequest, onLessonPrepare, onLessonStep, onStart]);

  const upsertLine = useCallback((line: Line) => {
    setLines((prev) => {
      const i = prev.findIndex((l) => l.id === line.id);
      if (i === -1) return [...prev, line].slice(-60);
      const next = prev.slice();
      next[i] = line;
      return next;
    });
  }, []);

  const cleanup = useCallback(() => {
    if (joinTimer.current) clearTimeout(joinTimer.current);
    joinTimer.current = null;
    const room = roomRef.current;
    roomRef.current = null;
    if (room) void room.disconnect();
    audioBox.current?.remove();
    audioBox.current = null;
  }, []);

  const start = useCallback(async () => {
    cleanup();
    setLines([]);
    setPlan(null);
    handlers.current.onStart?.();
    setAgentState("connecting");
    setMicOn(true);
    setStatus({ name: "connecting" });

    const room = new Room({ adaptiveStream: true, dynacast: true });
    roomRef.current = room;

    const onAgent = (p: Participant) => {
      if (!p.isAgent) return;
      if (joinTimer.current) clearTimeout(joinTimer.current);
      joinTimer.current = null;
      setAgentState(agentStateOf(p));
      const nextPlan = parseLessonPlan(p.attributes[ATTR_LESSON_PLAN]);
      if (nextPlan) setPlan(nextPlan);
    };

    room
      .on(RoomEvent.ParticipantConnected, onAgent)
      .on(RoomEvent.ParticipantAttributesChanged, (_changed, p) => onAgent(p))
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (track.kind !== Track.Kind.Audio) return;
        if (!audioBox.current) {
          audioBox.current = document.createElement("div");
          audioBox.current.hidden = true;
          document.body.appendChild(audioBox.current);
        }
        audioBox.current.appendChild(track.attach());
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach().forEach((el) => el.remove());
      })
      .on(RoomEvent.ParticipantDisconnected, (p) => {
        // O Orbe saiu (fim do tempo da aula ou erro): encerra a call.
        if (p.isAgent && roomRef.current === room) {
          cleanup();
          setStatus({ name: "ended" });
        }
      })
      .on(RoomEvent.Disconnected, () => {
        if (roomRef.current === room) {
          roomRef.current = null;
          setStatus({ name: "ended" });
        }
      });

    // Legendas: cada segmento chega como um fluxo de texto (aos pedaços).
    room.registerTextStreamHandler(TOPIC_TRANSCRIPTION, (reader: TextStreamReader, from) => {
      const attrs = reader.info.attributes ?? {};
      const id = attrs[ATTR_SEGMENT_ID] ?? reader.info.id;
      const who = from.identity === room.localParticipant.identity ? "aluno" : "orbe";
      void (async () => {
        let text = "";
        try {
          for await (const chunk of reader) {
            text += chunk;
            upsertLine({ id, who, text, final: false });
          }
        } catch {
          // fluxo interrompido: mantém o que chegou
        }
        if (text.trim()) upsertLine({ id, who, text, final: attrs[ATTR_FINAL] !== "false" });
      })();
    });

    // Lousa e aula com roteiro: só o agente Orbe pode pedir.
    const fromAgent = (identity: string) => room.remoteParticipants.get(identity)?.isAgent;
    room.registerRpcMethod(CALL_BOARD_RPC, async (data) => {
      const handler = handlers.current.onBoardRequest;
      if (!handler || !fromAgent(data.callerIdentity)) {
        return JSON.stringify({ ok: false, errors: ["lousa indisponível."] });
      }
      return handler(data.payload);
    });
    room.registerRpcMethod(CALL_LESSON_PREPARE_RPC, async (data) => {
      const handler = handlers.current.onLessonPrepare;
      if (!handler || !fromAgent(data.callerIdentity)) {
        return JSON.stringify({ ok: false, reason: "error", message: "aula indisponível." });
      }
      return handler(data.payload);
    });
    room.registerRpcMethod(CALL_LESSON_STEP_RPC, async (data) => {
      const handler = handlers.current.onLessonStep;
      if (!handler || !fromAgent(data.callerIdentity)) return JSON.stringify({ ok: false });
      return handler(data.payload);
    });

    try {
      const ticket = await fetchTicket();
      if (roomRef.current !== room) return; // o aluno cancelou
      await room.connect(ticket.serverUrl, ticket.token);
      await room.startAudio();
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
      } catch {
        // Sem microfone: a aula continua, o aluno escreve as perguntas.
        setMicOn(false);
      }
      setStatus({ name: "live" });
      for (const p of room.remoteParticipants.values()) onAgent(p);
      if (![...room.remoteParticipants.values()].some((p) => p.isAgent)) {
        joinTimer.current = setTimeout(() => {
          if (roomRef.current !== room) return;
          cleanup();
          setStatus({ name: "error", message: t.errors.agentMissing, canRetry: true });
        }, AGENT_JOIN_TIMEOUT_MS);
      }
    } catch (err) {
      if (roomRef.current !== room) return;
      cleanup();
      setStatus({
        name: "error",
        message: err instanceof CallError ? err.message : t.errors.failed,
        canRetry: err instanceof CallError ? err.canRetry : true,
      });
    }
  }, [cleanup, upsertLine]);

  const end = useCallback(() => {
    cleanup();
    setStatus({ name: "ended" });
  }, [cleanup]);

  const toggleMic = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !room.localParticipant.isMicrophoneEnabled;
    try {
      await room.localParticipant.setMicrophoneEnabled(next);
      setMicOn(next);
    } catch {
      setMicOn(false);
    }
  }, []);

  /** Pergunta por texto (mesmo efeito de falar). */
  const sendText = useCallback(
    async (text: string) => {
      const room = roomRef.current;
      const clean = text.trim().slice(0, 300);
      if (!room || !clean) return;
      await room.localParticipant.sendText(clean, { topic: TOPIC_CHAT });
      upsertLine({ id: `texto-${Date.now()}`, who: "aluno", text: clean, final: true });
    },
    [upsertLine],
  );

  // Sair da página encerra a call (e o custo dela).
  useEffect(() => cleanup, [cleanup]);

  return { status, agentState, lines, micOn, plan, start, end, toggleMic, sendText };
}
