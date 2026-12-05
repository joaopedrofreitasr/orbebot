"use client";

import { useActionState, useState } from "react";
import { FieldError, FormAlert, inputClass } from "@/components/forms/field";
import { PrimaryButton } from "@/components/ui/primary-button";
import { authenticate, type AuthMode, type LoginState } from "@/lib/auth/actions";
import { messages } from "@/lib/i18n/pt-BR";
import { cn } from "@/lib/utils";

const t = messages.auth;
const initial: LoginState = { status: "idle" };

export function LoginForm({
  next,
  linkError,
  initialMode = "login",
}: {
  next?: string;
  linkError: boolean;
  initialMode?: AuthMode;
}) {
  const [state, action, pending] = useActionState(authenticate, initial);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);

  if (state.status === "confirm") {
    return (
      <div role="status" className="flex w-full flex-col gap-3 text-left">
        <h2 className="text-lg font-semibold">{t.confirmTitle}</h2>
        <p className="text-sm text-text-soft">{t.confirmSent(state.email)}</p>
      </div>
    );
  }

  // O erro só aparece na aba em que aconteceu.
  const error = state.status === "error" && state.mode === mode ? state : null;
  const emailError = error && error.field === "email" ? error.message : undefined;
  const passwordError = error && error.field === "password" ? error.message : undefined;
  const formError = error && !error.field ? error.message : undefined;
  const typedEmail = state.status === "error" ? state.email : "";
  const signup = mode === "signup";

  return (
    <div className="flex w-full flex-col gap-4 text-left">
      <div
        role="group"
        aria-label={t.modeLabel}
        className="grid grid-cols-2 gap-1 rounded-pill border border-border bg-panel-2 p-1"
      >
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "min-h-10 rounded-pill text-sm font-semibold transition-[background-color,color]",
              mode === m ? "bg-primary-bg text-primary-fg" : "text-text-soft hover:text-text",
            )}
          >
            {m === "login" ? t.modeLogin : t.modeSignup}
          </button>
        ))}
      </div>

      <form action={action} className="flex flex-col gap-3" noValidate>
        {linkError && <FormAlert>{t.linkInvalid}</FormAlert>}
        {formError && <FormAlert>{formError}</FormAlert>}
        <input type="hidden" name="mode" value={mode} />
        {next && <input type="hidden" name="next" value={next} />}

        <label htmlFor="email" className="text-sm font-medium">
          {t.emailLabel}
        </label>
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          defaultValue={typedEmail}
          placeholder={t.emailPlaceholder}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "email-error" : undefined}
          className={inputClass}
        />
        <FieldError id="email-error">{emailError}</FieldError>

        <label htmlFor="password" className="mt-1 text-sm font-medium">
          {t.passwordLabel}
        </label>
        <input
          id="password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 8 : undefined}
          maxLength={72}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={
            [signup ? "password-hint" : "", passwordError ? "password-error" : ""]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={inputClass}
        />
        {signup && (
          <p id="password-hint" className="text-[13px] text-muted">
            {t.passwordHintSignup}
          </p>
        )}
        <FieldError id="password-error">{passwordError}</FieldError>

        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start text-sm text-text-soft">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.target.checked)}
            className="size-4 accent-current"
          />
          {t.showPassword}
        </label>

        <PrimaryButton type="submit" disabled={pending} className="w-full">
          {pending ? t.sending : signup ? t.submitSignup : t.submitLogin}
        </PrimaryButton>
      </form>
    </div>
  );
}
