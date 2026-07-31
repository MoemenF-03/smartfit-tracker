"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ArrowRight, Eye, EyeOff, MailCheck } from "lucide-react";

import { signupAction, type AuthState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

const INITIAL: AuthState = {};

export function SignupForm() {
  const [state, formAction, pending] = useActionState(signupAction, INITIAL);
  const [showPassword, setShowPassword] = useState(false);
  const t = useTranslations("auth");

  // Projects with email confirmation on never get a session from signUp —
  // this is the real next step, not an error.
  if (state.emailSent) {
    return (
      <div className="animate-fade-up rounded-2xl border border-line bg-ink-900 p-6 text-center">
        <div className="mx-auto grid size-12 place-items-center rounded-full border border-volt/30 bg-volt/10">
          <MailCheck className="size-5 text-volt" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-display text-lg font-semibold tracking-tight text-fg">
          {t("confirmEmailTitle")}
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">
          {t("confirmEmailBody", { email: state.emailSent })}
        </p>
        <p className="mt-5 text-[12.5px] text-fg-faint">
          {t("wrongAddress")}{" "}
          <Link href="/signup" className="text-volt underline-offset-4 hover:underline">
            {t("startOver")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      {state.error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-critical/30 bg-critical/10 px-4 py-3 text-[13px] text-fg"
        >
          <AlertTriangle className="mt-px size-4 shrink-0 text-critical" aria-hidden="true" />
          {state.error}
        </p>
      )}

      <Input
        label={t("name")}
        name="full_name"
        type="text"
        autoComplete="name"
        placeholder={t("namePlaceholder")}
        required
        error={state.fieldErrors?.full_name}
      />

      <Input
        label={t("email")}
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
        error={state.fieldErrors?.email}
      />

      <div className="relative">
        <Input
          label={t("password")}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder={t("passwordPlaceholder")}
          required
          className="pe-11"
          error={state.fieldErrors?.password}
          hint={state.fieldErrors?.password ? undefined : t("passwordHint")}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? t("hidePassword") : t("showPassword")}
          className="absolute end-3 top-[34px] rounded-md p-1.5 text-fg-faint transition-colors hover:text-fg"
        >
          {showPassword ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <Button type="submit" size="lg" fullWidth loading={pending}>
        {t("createAccount")}
        {/* Forward means "start" — it points the other way in RTL. */}
        <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </Button>
    </form>
  );
}
