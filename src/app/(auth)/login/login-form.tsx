"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, ArrowRight, Eye, EyeOff } from "lucide-react";

import { loginAction, type AuthState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

const INITIAL: AuthState = {};

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, INITIAL);
  const [showPassword, setShowPassword] = useState(false);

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
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
        error={state.fieldErrors?.email}
      />

      <div className="relative">
        <Input
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          placeholder="••••••••"
          required
          className="pr-11"
          error={state.fieldErrors?.password}
        />
        <button
          type="button"
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute right-3 top-[34px] rounded-md p-1.5 text-fg-faint transition-colors hover:text-fg"
        >
          {showPassword ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <Button type="submit" size="lg" fullWidth loading={pending}>
        Sign in
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </form>
  );
}
