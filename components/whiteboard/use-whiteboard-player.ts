"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { messages } from "@/lib/i18n/pt-BR";
import { wait, type VoiceProvider } from "@/lib/voice/voice-provider";
import {
  actionDuration,
  applyAction,
  buildBoard,
  DURATIONS,
  EMPTY_BOARD,
  type BoardState,
} from "./engine";
import type { LessonScript } from "./schema";

const t = messages.whiteboard;

export type PlayerState = {
  board: BoardState;
  /** Passos já concluídos (0..n). */
  index: number;
  /** Passo em execução, ou -1. */
  active: number;
  playing: boolean;
  /** Pausa pedida: termina o passo atual e para. */
  pausing: boolean;
  caption: string;
  speaking: boolean;
  /** Lousa sumindo antes de um "clear". */
  fading: boolean;
};

export type PlayerOptions = {
  /** Voz usada quando a voz está ligada. */
  voice: VoiceProvider;
  /** Usada quando a voz está desligada ou indisponível (só tempo de leitura). */
  silentVoice: VoiceProvider;
  voiceEnabled: boolean;
  /** 0,75 / 1 / 1,5 */
  speed: number;
  reducedMotion: boolean;
};

function initialState(): PlayerState {
  return {
    board: EMPTY_BOARD,
    index: 0,
    active: -1,
    playing: false,
    pausing: false,
    caption: t.intro,
    speaking: false,
    fading: false,
  };
}

export function useWhiteboardPlayer(script: LessonScript, options: PlayerOptions) {
  const [state, setState] = useState<PlayerState>(initialState);

  // Valores lidos dentro do loop assíncrono (sempre os mais recentes).
  const optsRef = useRef(options);
  const genRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const indexRef = useRef(0);
  const playingRef = useRef(false);
  const pauseRef = useRef(false);

  useEffect(() => {
    const prev = optsRef.current;
    optsRef.current = options;
    // Desligar a voz no meio da fala: corta o áudio (a aula segue no tempo de leitura).
    if (prev.voiceEnabled && !options.voiceEnabled) prev.voice.cancel();
  }, [options]);

  const update = useCallback(
    (patch: Partial<PlayerState> | ((s: PlayerState) => Partial<PlayerState>)) => {
      setState((s) => ({ ...s, ...(typeof patch === "function" ? patch(s) : patch) }));
    },
    [],
  );

  /** Cancela qualquer execução em andamento. Devolve a nova geração. */
  const cancelRun = useCallback((): number => {
    genRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    optsRef.current.voice.cancel();
    return genRef.current;
  }, []);

  const run = useCallback(
    async (from: number, gen: number) => {
      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;
      const alive = () => gen === genRef.current && !signal.aborted;
      const sleep = async (ms: number) => {
        await wait(ms / optsRef.current.speed, signal);
      };

      playingRef.current = true;
      update({ playing: true, pausing: false });
      const n = script.steps.length;

      for (let i = from; i < n; i++) {
        if (!alive()) return;
        const step = script.steps[i];
        if (!step) break;
        update({ active: i, caption: step.say });

        const o = optsRef.current;
        const voice = o.voiceEnabled && o.voice.isAvailable() ? o.voice : o.silentVoice;
        update({ speaking: true });
        const speech = voice.speak(step.say, { rate: o.speed, signal }).finally(() => {
          if (alive()) update({ speaking: false });
        });

        for (const action of step.do) {
          if (!alive()) return;
          const reduced = optsRef.current.reducedMotion;
          if (action.type === "clear" && !reduced) {
            update({ fading: true });
            await sleep(DURATIONS.clear);
            if (!alive()) return;
          }
          update((s) => ({
            board: applyAction(s.board, action, { animated: !reduced }),
            fading: false,
          }));
          // Movimento reduzido: sem animação, mas com respiro para acompanhar a fala.
          await sleep(actionDuration(action) * (reduced && action.type !== "pause" ? 0.3 : 1));
          await sleep(DURATIONS.gap);
        }

        await speech;
        if (!alive()) return;
        indexRef.current = i + 1;
        update({ index: i + 1 });

        if (pauseRef.current && i < n - 1) {
          pauseRef.current = false;
          playingRef.current = false;
          update({ playing: false, pausing: false, active: -1, speaking: false });
          return;
        }
      }

      if (!alive()) return;
      pauseRef.current = false;
      playingRef.current = false;
      update({ playing: false, pausing: false, active: -1, speaking: false, caption: t.finished });
    },
    [script, update],
  );

  /** Vai para o passo k (estado instantâneo) e, se pedido, começa a explicar dali. */
  const goTo = useCallback(
    (k: number, autoplay: boolean) => {
      const gen = cancelRun();
      const n = script.steps.length;
      const target = Math.max(0, Math.min(n, k));
      indexRef.current = target;
      playingRef.current = false;
      pauseRef.current = false;
      setState({
        board: buildBoard(script, target),
        index: target,
        active: -1,
        playing: false,
        pausing: false,
        caption:
          target > 0 && target < n
            ? (script.steps[target - 1]?.say ?? t.intro)
            : target >= n
              ? t.finished
              : t.intro,
        speaking: false,
        fading: false,
      });
      if (autoplay && target < n) void run(target, gen);
    },
    [cancelRun, run, script],
  );

  // Ao desmontar: para a fala e a execução. Para trocar de roteiro, remonte
  // o componente com outra `key` (o estado volta ao começo).
  useEffect(
    () => () => {
      cancelRun();
    },
    [cancelRun],
  );

  const toggle = useCallback(() => {
    if (playingRef.current) {
      pauseRef.current = true;
      update({ pausing: true });
      return;
    }
    goTo(indexRef.current >= script.steps.length ? 0 : indexRef.current, true);
  }, [goTo, script.steps.length, update]);

  const prev = useCallback(() => goTo(indexRef.current - 1, false), [goTo]);
  const next = useCallback(() => goTo(indexRef.current + 1, false), [goTo]);

  return { state, toggle, prev, next, goTo };
}
