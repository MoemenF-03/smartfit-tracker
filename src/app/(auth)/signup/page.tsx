import type { Metadata } from "next";
import Link from "next/link";

import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <div className="animate-fade-up">
      <div className="space-y-2">
        <p className="sf-eyebrow">Get started</p>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.035em] text-fg">
          Create your account
        </h1>
        <p className="text-sm leading-relaxed text-fg-muted">
          Two minutes of setup, then every number in the app is yours.
        </p>
      </div>

      <div className="mt-8">
        <SignupForm />
      </div>

      <p className="mt-8 text-center text-[13.5px] text-fg-muted">
        Already training with us?{" "}
        <Link
          href="/login"
          className="font-medium text-volt underline-offset-4 transition-colors hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
