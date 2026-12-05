"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  actionDuration,
  applyAction,
  DURATIONS,
  EMPTY_BOARD,
  type BoardState,
} from "@/components/whiteboard/engine";
import { actionSchema, type BoardAction } from "@/components/whiteboard/schema";
import {
  type BoardCheckResult,
  boardRpcPayloadSchema,
  MAX_BOARD_HISTORY,
} from "@/lib/call/board-contract";
import { wait } from "@/lib/voice/voice-provider";

const UNAVAILABLE: BoardCheckResult = {
  ok: false,
  errors: ["a lousa não está disponível agora; continue explicando só por voz."],
};

function parseResult(body: unknown): BoardCheckResult | null {
  if (typeof body !== "object" || body === null || !("ok" in body)) return null;
  if (body.ok === true) return { ok: true };
  if (
    body.ok === false &&
    "errors" in body &&
    Array.isArray(body.errors) &&
    body.errors.every((e) => typeof e === "string")
  ) {
    return { ok: false, errors: body.errors.slice(0, 10) };
  }
  return null;
}

/**
 * Lousa da aula por voz. O Orbe pede (por RPC) para escrever; o servidor
 * confere a forma e a matemática; só então as ações entram na fila e animam,
 * enquanto o Orbe explica em voz.
 */
export function useCallBoard({ reducedMotion }: { reducedMotion: boolean }) {
  const [board, setBoard] = useState<BoardState>(EMPTY_BOARD);
  const [fading, setFading] = useState(false);

  /** Passos aceitos desde o último "clear" (o servidor confere as marcas com eles). */
  const history = useRef<BoardAction[][]>([]);
  const queue = useRef<BoardAction[]>([]);
  const running = useRef(false);
  const abort = useRef(new AbortController());
  const reducedRef = useRef(reducedMotion);
  useEffect(() => {
    reducedRef.current = reducedMotion;
  }, [reducedMotion]);

  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    const { signal } = abort.current;
    try {
      while (queue.current.length > 0 && !signal.aborted) {
        const action = queue.current.shift();
        if (!action) break;
        const reduced = reducedRef.current;
        if (action.type === "clear" && !reduced) {
          setFading(true);
          await wait(DURATIONS.clear, signal);
          if (signal.aborted) break;
        }
        setBoard((s) => applyAction(s, action, { animated: !reduced }));
        setFading(false);
        await wait(actionDuration(action) * (reduced && action.type !== "pause" ? 0.3 : 1), signal);
        await wait(DURATIONS.gap, signal);
      }
    } finally {
      // Depois de um reset, a fila nova é de outro laço.
      if (!signal.aborted) running.current = false;
    }
  }, []);

  /** Atende o RPC do agente. Devolve o resultado em JSON (vai para o Orbe). */
  const handleRequest = useCallback(
    async (payload: string): Promise<string> => {
      let data: unknown;
      try {
        data = JSON.parse(payload);
      } catch {
        return JSON.stringify({ ok: false, errors: ["pedido da lousa não é JSON válido."] });
      }
      const req = boardRpcPayloadSchema.safeParse(data);
      if (!req.success) {
        return JSON.stringify({ ok: false, errors: ['envie de 1 a 10 ações em "actions".'] });
      }

      let result: BoardCheckResult = UNAVAILABLE;
      try {
        const res = await fetch("/api/orbe/call/board", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            history: history.current,
            actions: req.data.actions,
            check: req.data.check,
          }),
        });
        result = parseResult(await res.json()) ?? UNAVAILABLE;
      } catch {
        result = UNAVAILABLE;
      }

      if (result.ok) {
        // O servidor já validou; aqui só tipamos de novo antes de desenhar.
        const actions = req.data.actions.map((a) => actionSchema.parse(a));
        history.current = actions.some((a) => a.type === "clear")
          ? [actions]
          : [...history.current, actions].slice(-MAX_BOARD_HISTORY);
        queue.current.push(...actions);
        void drain();
      }
      return JSON.stringify(result);
    },
    [drain],
  );

  /**
   * Passo da aula com roteiro (já validado e conferido no servidor): espera a lousa
   * terminar o passo anterior e começa este. Resolve quando o passo começa a ser
   * desenhado, para a fala dele começar junto.
   */
  const playStep = useCallback(
    async (actions: BoardAction[]) => {
      const { signal } = abort.current;
      while ((running.current || queue.current.length > 0) && !signal.aborted) {
        await wait(100, signal);
      }
      if (signal.aborted || actions.length === 0) return;
      history.current = actions.some((a) => a.type === "clear")
        ? [actions]
        : [...history.current, actions].slice(-MAX_BOARD_HISTORY);
      queue.current.push(...actions);
      void drain();
    },
    [drain],
  );

  /** Lousa limpa para uma nova aula. */
  const reset = useCallback(() => {
    abort.current.abort();
    abort.current = new AbortController();
    queue.current = [];
    history.current = [];
    running.current = false;
    setBoard(EMPTY_BOARD);
    setFading(false);
  }, []);

  useEffect(() => () => abort.current.abort(), []);

  return { board, fading, handleRequest, playStep, reset };
}
