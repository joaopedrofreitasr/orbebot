"use client";

import { useCallback, useRef, useState } from "react";
import type { LessonScript } from "@/components/whiteboard/schema";
import {
  type LessonPrepareReply,
  type LessonStepReply,
  lessonPrepareRequestSchema,
  lessonStepRequestSchema,
} from "@/lib/call/board-contract";
import type { BoardAction } from "@/components/whiteboard/schema";
import { claimLessonPack, type LessonPack } from "@/lib/catalog/actions";
import { pickClosing, withClosing } from "@/lib/catalog/closings";
import { generateLessonPack } from "@/lib/catalog/generate-pack";
import { fetchLessonScript } from "./request-lesson";

export type ScriptStatus =
  { name: "idle" } | { name: "preparing"; topic: string } | { name: "ready"; title: string };

function parse(payload: string): unknown {
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

/**
 * Aula com roteiro na call. O agente pede para preparar a aula: aqui buscamos
 * o roteiro (Sonnet, conferido com mathjs, com cache) e guardamos. Depois o
 * agente pede um passo por vez: desenhamos o passo na lousa e devolvemos a
 * fala dele, que o Orbe diz enquanto a lousa desenha.
 */
export function useCallScript({
  playStep,
}: {
  /** Desenha um passo na lousa, depois que o anterior terminar. */
  playStep: (actions: BoardAction[]) => Promise<void>;
}) {
  const [status, setStatus] = useState<ScriptStatus>({ name: "idle" });
  const [currentStep, setCurrentStep] = useState(-1);
  const script = useRef<LessonScript | null>(null);
  const [scriptState, setScriptState] = useState<LessonScript | null>(null);
  /** Aula pronta em andamento: no "Sua vez" o material dela vai para o aluno. */
  const catalogSlug = useRef<string | null>(null);
  /** Aula gerada na hora: o material é preparado durante a aula. */
  const generating = useRef<Promise<LessonPack> | null>(null);
  const [pack, setPack] = useState<LessonPack | "loading" | null>(null);

  const prepare = useCallback(async (payload: string): Promise<string> => {
    const req = lessonPrepareRequestSchema.safeParse(parse(payload));
    if (!req.success) {
      const reply: LessonPrepareReply = {
        ok: false,
        reason: "error",
        message: 'mande o tema da aula em "topic" (3 a 200 caracteres).',
      };
      return JSON.stringify(reply);
    }
    setStatus({ name: "preparing", topic: req.data.topic });
    const r = await fetchLessonScript(req.data.topic);
    if (r.kind !== "lesson") {
      setStatus(script.current ? { name: "ready", title: script.current.title } : { name: "idle" });
      const reply: LessonPrepareReply = {
        ok: false,
        reason: r.kind === "off_topic" ? "off_topic" : "error",
        message: r.message.slice(0, 300),
        ...(r.kind === "error" ? { code: r.code.slice(0, 40) } : {}),
      };
      return JSON.stringify(reply);
    }
    // O "Sua vez" anuncia o material preparado. Aula pronta: o material já
    // existe; aula gerada na hora: ele começa a ser gerado agora, durante a aula.
    const ready = withClosing(r.script, pickClosing());
    catalogSlug.current = r.catalogSlug;
    generating.current = r.catalogSlug
      ? null
      : generateLessonPack(r.script.title).catch((): LessonPack => ({ ok: false }));
    setPack(null);
    script.current = ready;
    setScriptState(ready);
    setCurrentStep(-1);
    setStatus({ name: "ready", title: r.script.title });
    const reply: LessonPrepareReply = {
      ok: true,
      title: r.script.title,
      plan: r.script.plan,
      steps: r.script.steps.length,
    };
    return JSON.stringify(reply);
  }, []);

  const step = useCallback(
    async (payload: string): Promise<string> => {
      const req = lessonStepRequestSchema.safeParse(parse(payload));
      const s = req.success ? script.current?.steps[req.data.index] : undefined;
      if (!req.success || !s) {
        const reply: LessonStepReply = { ok: false };
        return JSON.stringify(reply);
      }
      // Último passo ("Sua vez"): o material da aula aparece para o aluno.
      if (req.data.index === (script.current?.steps.length ?? 0) - 1) {
        const slug = catalogSlug.current;
        const pending = slug
          ? claimLessonPack(slug).catch((): LessonPack => ({ ok: false }))
          : generating.current;
        catalogSlug.current = null;
        generating.current = null;
        if (pending) {
          setPack("loading");
          void pending.then(setPack);
        }
      }
      await playStep(s.do);
      setCurrentStep(req.data.index);
      const reply: LessonStepReply = { ok: true, say: s.say };
      return JSON.stringify(reply);
    },
    [playStep],
  );

  const reset = useCallback(() => {
    script.current = null;
    catalogSlug.current = null;
    generating.current = null;
    setScriptState(null);
    setCurrentStep(-1);
    setPack(null);
    setStatus({ name: "idle" });
  }, []);

  // Plano da aula: etapas do roteiro e a etapa do passo que está na lousa.
  const plan =
    scriptState && scriptState.plan.length > 0
      ? {
          steps: scriptState.plan,
          current: Math.max(0, planIndexOf(scriptState, currentStep)),
        }
      : null;

  return { status, plan, pack, prepare, step, reset };
}

/** Etapa do plano de um passo (o último plan_index informado até ele). */
export function planIndexOf(script: LessonScript, stepIndex: number): number {
  let current = 0;
  for (let i = 0; i <= stepIndex && i < script.steps.length; i++) {
    const p = script.steps[i]?.plan_index;
    if (p !== undefined) current = p;
  }
  return Math.min(current, Math.max(0, script.plan.length - 1));
}
