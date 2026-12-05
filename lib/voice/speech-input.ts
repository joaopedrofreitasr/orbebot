"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Microfone do navegador (Web Speech API, reconhecimento de fala em pt-BR).
 * Grátis e sem servidor nosso: o áudio vai para o serviço de voz do próprio
 * navegador. Não existe em todo navegador (ex.: Firefox); aí o aluno digita.
 */

type RecognitionResult = { 0: { transcript: string }; isFinal: boolean };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => undefined;

export type SpeechInput = {
  supported: boolean;
  listening: boolean;
  /** Texto ouvido até agora (vai sendo corrigido enquanto o aluno fala). */
  transcript: string;
  error: "denied" | "no_speech" | "failed" | null;
  start: () => void;
  stop: () => void;
};

/** Ouve uma frase. `onFinal` recebe o texto quando o aluno para de falar. */
export function useSpeechInput(onFinal: (text: string) => void): SpeechInput {
  const supported = useSyncExternalStore(
    noop,
    () => recognitionCtor() !== null,
    () => false,
  );
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<SpeechInput["error"]>(null);
  const rec = useRef<Recognition | null>(null);
  const finalRef = useRef(onFinal);
  useEffect(() => {
    finalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = "pt-BR";
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let heard = "";
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i]?.[0].transcript ?? "";
      heard = text.trim();
      setTranscript(heard);
    };
    r.onerror = (e) => {
      setError(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "denied"
          : e.error === "no-speech"
            ? "no_speech"
            : e.error === "aborted"
              ? null
              : "failed",
      );
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      if (heard) finalRef.current(heard);
    };
    setError(null);
    setTranscript("");
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setError("failed");
    }
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);

  return { supported, listening, transcript, error, start, stop };
}
