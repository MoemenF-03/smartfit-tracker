import type { Metadata } from "next";
import Link from "next/link";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; confirmed?: string }>;
}) {
  const params = await searchParams;

  return (
    <div className="animate-fade-up">
      <div className="space-y-2">
        <p className="sf-eyebrow">Welcome back</p>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.035em] text-fg">
          Sign in to SmartFit
        </h1>
        <p className="text-sm leading-relaxed text-fg-muted">
          Pick up where the last session left off.
        </p>
      </div>

      {params.confirmed === "1" && (
        <p className="mt-6 rounded-xl border border-good/30 bg-good/10 px-4 py-3 text-[13px] text-fg">
          Email confirmed. Sign in to finish setting up your profile.
        </p>
      )}

      <div className="mt-8">
        <LoginForm next={params.next} />
      </div>

      <p className="mt-8 text-center text-[13.5px] text-fg-muted">
        New here?{" "}
        <Link
          href="/signup"
          className="font-medium text-volt underline-offset-4 transition-colors hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
