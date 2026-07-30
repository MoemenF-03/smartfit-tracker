"use client";

import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";

import { Button, ButtonLink } from "@/components/ui/button";

/**
 * Route-level error boundary. Anything a Server Component or action throws
 * lands here instead of a blank screen.
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="grid size-12 place-items-center rounded-full border border-critical/30 bg-critical/10">
        <TriangleAlert className="size-5 text-critical" aria-hidden="true" strokeWidth={1.75} />
      </div>

      <h1 className="mt-6 font-display text-[24px] font-semibold tracking-[-0.03em] text-fg">
        Something broke on our side
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-fg-muted">
        Your data is safe — this screen failed to render, nothing was written. Try again, and if it
        keeps happening the message below is the useful part.
      </p>

      {error.message && (
        <p className="mt-5 w-full break-words rounded-xl border border-line bg-ink-900 px-4 py-3 text-left font-mono text-[11.5px] leading-relaxed text-fg-muted">
          {error.message}
          {error.digest && <span className="block mt-1 text-fg-faint">digest: {error.digest}</span>}
        </p>
      )}

      <div className="mt-7 flex gap-2">
        <Button
          onClick={reset}
          icon={<RefreshCw className="size-4" aria-hidden="true" strokeWidth={2} />}
        >
          Try again
        </Button>
        <ButtonLink href="/dashboard" variant="secondary">
          Back to dashboard
        </ButtonLink>
      </div>
    </main>
  );
}
