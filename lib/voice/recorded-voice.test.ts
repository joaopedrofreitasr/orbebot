import { describe, expect, it, vi } from "vitest";
import { catalogAudioUrl, RecordedVoice } from "./recorded-voice";
import type { VoiceProvider } from "./voice-provider";

function fakeFallback(): VoiceProvider & { speak: ReturnType<typeof vi.fn> } {
  return {
    id: "fake",
    isAvailable: () => true,
    speak: vi.fn(async () => {}),
    cancel: vi.fn(),
  };
}

describe("catalogAudioUrl", () => {
  it("monta a URL pública do bucket", () => {
    expect(catalogAudioUrl("https://x.supabase.co/", "pa/abc/0.mp3")).toBe(
      "https://x.supabase.co/storage/v1/object/public/catalog-audio/pa/abc/0.mp3",
    );
  });
});

describe("RecordedVoice", () => {
  it("usa a voz reserva para fala sem áudio", async () => {
    const fallback = fakeFallback();
    const voice = new RecordedVoice([], fallback);
    await voice.speak("Olá", { rate: 1 });
    expect(fallback.speak).toHaveBeenCalledWith("Olá", { rate: 1 });
  });

  it("toca o áudio da fala e termina quando ele acaba", async () => {
    const played: string[] = [];
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      played.push(this.src);
      queueMicrotask(() => this.dispatchEvent(new Event("ended")));
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const fallback = fakeFallback();
    const voice = new RecordedVoice([{ text: "Passo um", url: "https://a/0.mp3" }], fallback);
    await voice.speak("Passo um", { rate: 1 });
    expect(played).toEqual(["https://a/0.mp3"]);
    expect(fallback.speak).not.toHaveBeenCalled();
  });

  it("cai na voz reserva se o áudio falhar", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("bloqueado"));
    const fallback = fakeFallback();
    const voice = new RecordedVoice([{ text: "Passo um", url: "https://a/0.mp3" }], fallback);
    await voice.speak("Passo um", { rate: 1 });
    expect(fallback.speak).toHaveBeenCalledTimes(1);
  });
});
