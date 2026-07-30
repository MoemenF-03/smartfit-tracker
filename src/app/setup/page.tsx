import type { Metadata } from "next";
import { Database, FileKey, Rocket, Terminal } from "lucide-react";

import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Setup required" };

const STEPS = [
  {
    icon: Database,
    title: "Create a Supabase project",
    body: "supabase.com → New project. Pick a region near you and save the database password somewhere safe.",
  },
  {
    icon: Terminal,
    title: "Run the schema",
    body: "Open the SQL Editor in your project, paste the whole of supabase/schema.sql from this repo, and press RUN.",
  },
  {
    icon: FileKey,
    title: "Fill in .env.local",
    body: "Copy .env.example to .env.local, then paste the Project URL and the anon/publishable key from Project Settings → API.",
  },
  {
    icon: Rocket,
    title: "Restart the dev server",
    body: "Environment variables are read at boot. Stop npm run dev, start it again, and this screen disappears.",
  },
];

/**
 * The pre-credentials state. Reached only when the Supabase environment
 * variables are missing, so a fresh clone runs and explains itself instead of
 * throwing a stack trace.
 */
export default function SetupPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-5 py-16">
      <Logo className="mb-10" />

      <p className="sf-eyebrow">Setup required</p>
      <h1 className="mt-3 font-display text-[34px] font-semibold leading-tight tracking-[-0.04em] text-fg">
        Four steps and you&apos;re training.
      </h1>
      <p className="mt-3 max-w-lg text-sm leading-relaxed text-fg-muted">
        SmartFit needs a Supabase project for authentication and storage. It&apos;s free, takes
        about three minutes, and nothing here works until it&apos;s connected.
      </p>

      <ol className="mt-10 space-y-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="sf-card flex gap-4 p-5">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-line-strong bg-ink-850">
              <step.icon className="size-4 text-volt" aria-hidden="true" strokeWidth={1.75} />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] tracking-[0.14em] text-fg-faint">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-[15px] font-semibold tracking-tight text-fg">
                  {step.title}
                </span>
              </p>
              <p className="text-[13px] leading-relaxed text-fg-muted">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <p className="mt-8 rounded-xl border border-line bg-ink-900 px-4 py-3 font-mono text-[12px] leading-relaxed text-fg-muted">
        NEXT_PUBLIC_SUPABASE_URL=<span className="text-fg-faint">https://xxxx.supabase.co</span>
        <br />
        NEXT_PUBLIC_SUPABASE_ANON_KEY=<span className="text-fg-faint">eyJhbGciOi…</span>
        <br />
        NEXT_PUBLIC_SITE_URL=<span className="text-fg-faint">http://localhost:3000</span>
      </p>
    </main>
  );
}
