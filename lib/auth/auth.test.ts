import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, hasCurrentConsents } from "./consent";
import { isPublicPath, safeNextPath } from "./paths";
import { credentialsSchema, onboardingSchema } from "./schemas";

describe("safeNextPath", () => {
  it("aceita caminhos internos", () => {
    expect(safeNextPath("/flashcards")).toBe("/flashcards");
    expect(safeNextPath("/chat?id=1")).toBe("/chat?id=1");
  });

  it("bloqueia redirecionamento para fora (open redirect)", () => {
    for (const bad of [
      "https://mal.com",
      "//mal.com",
      "/\\mal.com",
      "mal.com",
      "",
      "/login",
      "/auth/confirm",
      undefined,
      42,
    ]) {
      expect(safeNextPath(bad)).toBe("/");
    }
  });
});

describe("isPublicPath", () => {
  it("só login, auth, termos e privacidade são públicos", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/auth/confirm")).toBe(true);
    expect(isPublicPath("/termos")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/boas-vindas")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});

describe("credentialsSchema", () => {
  const login = { mode: "login", email: "  Ana@Exemplo.COM ", password: "x" };

  it("normaliza o e-mail", () => {
    expect(credentialsSchema.parse(login).email).toBe("ana@exemplo.com");
  });

  it("recusa e-mail inválido", () => {
    expect(credentialsSchema.safeParse({ ...login, email: "ana" }).success).toBe(false);
  });

  it("exige senha para entrar", () => {
    expect(credentialsSchema.safeParse({ ...login, password: "" }).success).toBe(false);
  });

  it("no cadastro, exige senha de 8 a 72 caracteres", () => {
    const signup = { ...login, mode: "signup" };
    expect(credentialsSchema.safeParse({ ...signup, password: "1234567" }).success).toBe(false);
    expect(credentialsSchema.safeParse({ ...signup, password: "12345678" }).success).toBe(true);
    expect(credentialsSchema.safeParse({ ...signup, password: "a".repeat(73) }).success).toBe(
      false,
    );
  });

  it("recusa modo desconhecido", () => {
    expect(credentialsSchema.safeParse({ ...login, mode: "admin" }).success).toBe(false);
  });
});

describe("onboardingSchema", () => {
  const valid = { displayName: " Ana ", grade: "2", acceptTerms: "on", acceptPrivacy: "on" };

  it("aceita apelido, ano e os dois aceites", () => {
    expect(onboardingSchema.parse(valid)).toEqual({
      displayName: "Ana",
      grade: 2,
      acceptTerms: "on",
      acceptPrivacy: "on",
    });
  });

  it("exige os dois aceites", () => {
    expect(onboardingSchema.safeParse({ ...valid, acceptTerms: null }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, acceptPrivacy: null }).success).toBe(false);
  });

  it("recusa ano fora de 1 a 3", () => {
    expect(onboardingSchema.safeParse({ ...valid, grade: "4" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, grade: null }).success).toBe(false);
  });

  it("recusa dados pessoais no apelido (e-mail, documento)", () => {
    expect(onboardingSchema.safeParse({ ...valid, displayName: "ana@x.com" }).success).toBe(false);
    expect(onboardingSchema.safeParse({ ...valid, displayName: "Ana 12345678" }).success).toBe(
      false,
    );
  });
});

describe("hasCurrentConsents", () => {
  it("exige termos e privacidade na versão atual", () => {
    expect(hasCurrentConsents([])).toBe(false);
    expect(hasCurrentConsents([{ kind: "terms", version: CONSENT_VERSION }])).toBe(false);
    expect(
      hasCurrentConsents([
        { kind: "terms", version: CONSENT_VERSION },
        { kind: "privacy", version: "versao-antiga" },
      ]),
    ).toBe(false);
    expect(
      hasCurrentConsents([
        { kind: "terms", version: CONSENT_VERSION },
        { kind: "privacy", version: CONSENT_VERSION },
      ]),
    ).toBe(true);
  });
});
