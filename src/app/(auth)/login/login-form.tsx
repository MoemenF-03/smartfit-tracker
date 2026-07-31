"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, ArrowRight, Eye, EyeOff } from "lucide-react";

import { loginAction, type AuthState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

const INITIAL: AuthState = {};

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);
  const [showPassword, setShowPassword] = useState(false);
  const t = useTranslations("auth");

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="next" value={next ?? "/dashboard"} />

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
          autoComplete="current-password"
          placeholder="••••••••"
          required
          className="pe-11"
          error={state.fieldErrors?.password}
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
        {t("signIn")}
        {/* Forward means "start" — it points the other way in RTL. */}
        <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </Button>
    </form>
  );
}
