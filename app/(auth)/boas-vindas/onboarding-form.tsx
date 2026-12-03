"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FieldError, FormAlert, inputClass } from "@/components/forms/field";
import { PrimaryButton } from "@/components/ui/primary-button";
import { completeOnboarding, type OnboardingState } from "@/lib/auth/actions";
import { messages } from "@/lib/i18n/pt-BR";

const t = messages.auth;
const initial: OnboardingState = { status: "idle" };
const grades = [1, 2, 3] as const;

export function OnboardingForm({
  defaultName,
  defaultGrade,
}: {
  defaultName: string;
  defaultGrade: number | null;
}) {
  const [state, action, pending] = useActionState(completeOnboarding, initial);
  const errors = state.status === "error" ? state.errors : {};
  // Depois de um erro, reexibe o que o aluno digitou (o React limpa o formulário).
  const values = state.status === "error" ? state.values : null;
  const name = values ? values.displayName : defaultName;
  const grade = values ? Number(values.grade) || null : defaultGrade;

  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {errors.form && <FormAlert>{errors.form}</FormAlert>}

      <div className="flex flex-col gap-2">
        <label htmlFor="displayName" className="text-sm font-medium">
          {t.nameLabel}
        </label>
        <input
          id="displayName"
          name="displayName"
          defaultValue={name}
          maxLength={60}
          autoComplete="nickname"
          required
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={
            errors.displayName ? "displayName-hint displayName-error" : "displayName-hint"
          }
          className={inputClass}
        />
        <p id="displayName-hint" className="text-[13px] text-muted">
          {t.nameHint}
        </p>
        <FieldError id="displayName-error">{errors.displayName}</FieldError>
      </div>

      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={errors.grade ? "grade-error" : undefined}
      >
        <legend className="mb-2 text-sm font-medium">{t.gradeLabel}</legend>
        <div className="flex flex-wrap gap-2.5">
          {grades.map((g) => (
            <label
              key={g}
              className="inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-border bg-panel px-[18px] text-sm text-text-soft has-checked:border-primary-bg has-checked:bg-primary-bg has-checked:font-semibold has-checked:text-primary-fg has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                name="grade"
                value={g}
                defaultChecked={grade === g}
                className="sr-only"
                required
              />
              {t.gradeOption(g)}
            </label>
          ))}
        </div>
        <FieldError id="grade-error">{errors.grade}</FieldError>
      </fieldset>

      <div className="flex flex-col gap-3 rounded-[16px] border border-border bg-panel-2 p-4">
        <p className="text-[13px] text-text-soft">{t.privacyNotice}</p>
        <p className="text-[13px] text-muted">{t.minorNotice}</p>

        <Checkbox
          name="acceptTerms"
          error={errors.acceptTerms}
          defaultChecked={values?.acceptTerms}
        >
          {t.acceptTermsPrefix}{" "}
          <Link href="/termos" target="_blank" className="underline underline-offset-4">
            {t.termsLink}
          </Link>
        </Checkbox>
        <Checkbox
          name="acceptPrivacy"
          error={errors.acceptPrivacy}
          defaultChecked={values?.acceptPrivacy}
        >
          {t.acceptPrivacyPrefix}{" "}
          <Link href="/privacidade" target="_blank" className="underline underline-offset-4">
            {t.privacyLink}
          </Link>
        </Checkbox>
      </div>

      <PrimaryButton type="submit" disabled={pending} className="w-full">
        {pending ? t.saving : t.save}
      </PrimaryButton>
    </form>
  );
}

function Checkbox({
  name,
  error,
  defaultChecked,
  children,
}: {
  name: string;
  error?: string;
  defaultChecked?: boolean;
  children: React.ReactNode;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1">
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name={name}
          defaultChecked={defaultChecked}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="size-5 shrink-0 accent-[var(--primary-bg)]"
        />
        <span>{children}</span>
      </label>
      <FieldError id={errorId}>{error}</FieldError>
    </div>
  );
}
