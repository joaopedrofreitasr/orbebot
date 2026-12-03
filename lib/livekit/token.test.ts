// @vitest-environment node
import { TokenVerifier } from "livekit-server-sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AGENT_NAME as AGENT_SIDE_NAME, parseCallMetadata } from "@/agent/src/config";
import { AGENT_NAME, createCallTicket, isVoiceLabEnabled } from "./token";

const SCHOOL = "7b0a7f9e-3c1d-4e8a-9b2f-1a2b3c4d5e6f";
const KEY = "APItest";
const SECRET = "segredo-de-teste-bem-comprido-123456";

describe("createCallTicket", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.LIVEKIT_URL = "wss://orbe-test.livekit.cloud";
    process.env.LIVEKIT_API_KEY = KEY;
    process.env.LIVEKIT_API_SECRET = SECRET;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("cria uma sala própria, chama o agente e leva só escola e ano", async () => {
    const ticket = await createCallTicket({ userId: "aluno-1", schoolId: SCHOOL, grade: 2 });
    expect(ticket.serverUrl).toBe("wss://orbe-test.livekit.cloud");

    const claims = await new TokenVerifier(KEY, SECRET).verify(ticket.token);
    expect(claims.sub).toBe("aluno-1");
    expect(claims.name).toBe("Aluno");
    expect(JSON.parse(claims.metadata ?? "")).toEqual({ v: 1, schoolId: SCHOOL, grade: 2 });
    expect(claims.video?.room).toMatch(/^aula-[0-9a-f-]{36}$/);
    expect(claims.video?.roomJoin).toBe(true);
    // Só o microfone: sem câmera nem compartilhamento de tela.
    expect(claims.video?.canPublishSources).toEqual(["microphone"]);
    expect(claims.video?.roomAdmin).toBeFalsy();
    expect(claims.roomConfig?.agents?.[0]?.agentName).toBe(AGENT_NAME);
    // Expira em minutos, não em horas.
    expect((claims.exp ?? 0) - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(600);
  });

  it("cada ingresso tem uma sala diferente", async () => {
    const v = new TokenVerifier(KEY, SECRET);
    const a = await v.verify(
      (await createCallTicket({ userId: "a", schoolId: SCHOOL, grade: null })).token,
    );
    const b = await v.verify(
      (await createCallTicket({ userId: "a", schoolId: SCHOOL, grade: null })).token,
    );
    expect(a.video?.room).not.toBe(b.video?.room);
  });

  it("sem configuração, avisa com ConfigError", async () => {
    delete process.env.LIVEKIT_API_SECRET;
    await expect(createCallTicket({ userId: "a", schoolId: SCHOOL, grade: 1 })).rejects.toThrow(
      /LiveKit não configurado/,
    );
  });

  it("usa o mesmo nome de agente que o agente registra", () => {
    expect(AGENT_NAME).toBe(AGENT_SIDE_NAME);
  });

  it("leva a voz do teste só quando escolhida, e o agente entende", async () => {
    const v = new TokenVerifier(KEY, SECRET);
    const claims = await v.verify(
      (await createCallTicket({ userId: "a", schoolId: SCHOOL, grade: 1, voice: "inworld-mini" }))
        .token,
    );
    expect(JSON.parse(claims.metadata ?? "")).toEqual({
      v: 1,
      schoolId: SCHOOL,
      grade: 1,
      voice: "inworld-mini",
    });
    expect(parseCallMetadata(claims.metadata)?.voice).toBe("inworld-mini");
    expect(parseCallMetadata(JSON.stringify({ v: 1, schoolId: SCHOOL, grade: 1 }))?.voice).toBe(
      undefined,
    );
    expect(
      parseCallMetadata(JSON.stringify({ v: 1, schoolId: SCHOOL, grade: 1, voice: "outra" })),
    ).toBeNull();
  });
});

describe("isVoiceLabEnabled", () => {
  it("liga no link de teste e desliga no site oficial", () => {
    expect(isVoiceLabEnabled({ VERCEL_ENV: "preview" })).toBe(true);
    expect(isVoiceLabEnabled({})).toBe(true);
    expect(isVoiceLabEnabled({ VERCEL_ENV: "production" })).toBe(false);
    expect(isVoiceLabEnabled({ VERCEL_ENV: "production", ORBE_VOICE_LAB: "1" })).toBe(true);
    expect(isVoiceLabEnabled({ VERCEL_ENV: "preview", ORBE_VOICE_LAB: "0" })).toBe(false);
  });
});
