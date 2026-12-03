"use client";

import { useActionState } from "react";
import { FieldError, FormAlert, inputClass } from "@/components/forms/field";
import { PrimaryButton } from "@/components/ui/primary-button";
import { sendMagicLink, type LoginState } from "@/lib/auth/actions";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.auth;
const initial: LoginState = { status: "idle" };

export function LoginForm({ next, linkError }: { next?: string; linkError: boolean }) {
  const [state, action, pending] = useActionState(sendMagicLink, initial);

  if (state.status === "sent") {
    return (
      <div role="status" className="flex w-full flex-col gap-3 text-left">
        <h2 className="text-lg font-semibold">{t.linkSentTitle}</h2>
        <p className="text-sm text-text-soft">{t.linkSent(state.email)}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 self-start text-sm text-muted underline underline-offset-4 hover:text-text"
        >
          {t.useOtherEmail}
        </button>
      </div>
    );
  }

  const error = state.status === "error" ? state.message : undefined;
  const typedEmail = state.status === "error" ? state.email : "";

  return (
    <form action={action} className="flex w-full flex-col gap-3 text-left" noValidate>
      {linkError && <FormAlert>{t.linkInvalid}</FormAlert>}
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
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "email-error" : undefined}
        className={inputClass}
      />
      <FieldError id="email-error">{error}</FieldError>
      <PrimaryButton type="submit" disabled={pending} className="mt-1 w-full">
        {pending ? t.sending : t.sendLink}
      </PrimaryButton>
    </form>
  );
}
