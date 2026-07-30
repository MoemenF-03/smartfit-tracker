"use server";

import { redirect } from "next/navigation";

import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import type { FieldErrors } from "@/lib/validation";
import { hasErrors, requiredText, validateEmail, validatePassword } from "@/lib/validation";

export interface AuthState {
  error?: string;
  fieldErrors?: FieldErrors;
  /** Set when Supabase has email confirmation switched on. */
  emailSent?: string;
}

/** Only allow same-origin relative paths through the `?next=` parameter. */
function safeNext(value: FormDataEntryValue | null): string {
  if (typeof value !== "string") return "/dashboard";
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function loginAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const fieldErrors: FieldErrors = {};
  const email = validateEmail(formData, fieldErrors);
  const password = validatePassword(formData, fieldErrors);
  if (hasErrors(fieldErrors)) return { fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Supabase deliberately does not say which half was wrong; neither do we.
    return {
      error:
        error.message === "Invalid login credentials"
          ? "That email and password don't match an account."
          : error.message,
    };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signupAction(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const fieldErrors: FieldErrors = {};
  const fullName = requiredText(formData, "full_name", fieldErrors, "Name", 80);
  const email = validateEmail(formData, fieldErrors);
  const password = validatePassword(formData, fieldErrors);
  if (hasErrors(fieldErrors)) return { fieldErrors };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/onboarding`,
    },
  });

  if (error) {
    return {
      error:
        error.message.toLowerCase().includes("already registered")
          ? "An account with that email already exists. Try signing in."
          : error.message,
    };
  }

  // Projects with email confirmation enabled return a user but no session.
  if (!data.session) {
    return { emailSent: email };
  }

  redirect("/onboarding");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
