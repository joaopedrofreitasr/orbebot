import { z } from "zod";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.auth.errors;

const emailSchema = z
  .string({ error: t.emailInvalid })
  .trim()
  .toLowerCase()
  .max(254, t.emailInvalid)
  .pipe(z.email(t.emailInvalid));

export const loginSchema = z.object({
  mode: z.literal("login"),
  email: emailSchema,
  password: z
    .string({ error: t.passwordRequired })
    .min(1, t.passwordRequired)
    .max(72, t.passwordLong),
  next: z.string().optional(),
});

export const signupSchema = z.object({
  mode: z.literal("signup"),
  email: emailSchema,
  password: z.string({ error: t.passwordShort }).min(8, t.passwordShort).max(72, t.passwordLong),
  next: z.string().optional(),
});

/** Entrar ou criar conta com e-mail e senha. */
export const credentialsSchema = z.discriminatedUnion("mode", [loginSchema, signupSchema]);

/** Ano do ensino médio vindo do formulário ("1", "2" ou "3"). */
const gradeSchema = z.coerce
  .number({ error: t.gradeRequired })
  .int(t.gradeRequired)
  .min(1, t.gradeRequired)
  .max(3, t.gradeRequired);

export const profileSchema = z.object({
  displayName: z
    .string({ error: t.nameRequired })
    .trim()
    .min(1, t.nameRequired)
    .max(60, t.nameTooLong)
    // Minimização de dados: um apelido basta; nada de e-mail ou números longos.
    .refine((v) => !v.includes("@") && !/\d{4,}/.test(v), t.nameNoPersonalData),
  grade: gradeSchema,
});

export const onboardingSchema = profileSchema.extend({
  acceptTerms: z.literal("on", { error: t.mustAcceptTerms }),
  acceptPrivacy: z.literal("on", { error: t.mustAcceptPrivacy }),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;

/** Primeira mensagem de erro por campo, para mostrar no formulário. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
