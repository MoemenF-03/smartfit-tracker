import { Compass } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="relative">
        <div className="absolute -inset-6 rounded-full border border-line/70" aria-hidden="true" />
        <div className="absolute -inset-3 rounded-full border border-line" aria-hidden="true" />
        <div className="relative grid size-12 place-items-center rounded-full border border-line-strong bg-ink-900">
          <Compass className="size-5 text-fg-muted" aria-hidden="true" strokeWidth={1.75} />
        </div>
      </div>

      <p className="sf-eyebrow mt-9">Error 404</p>
      <h1 className="mt-3 font-display text-[26px] font-semibold tracking-[-0.03em] text-fg">
        This page isn&apos;t in the program
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-fg-muted">
        The link is broken, or whatever used to be here has been deleted.
      </p>

      <div className="mt-7 flex gap-2">
        <ButtonLink href="/dashboard">Back to dashboard</ButtonLink>
        <ButtonLink href="/workouts" variant="secondary">
          View workouts
        </ButtonLink>
      </div>
    </main>
  );
}
