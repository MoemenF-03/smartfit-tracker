"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CircleAlert,
  Dumbbell,
  NotebookPen,
  Plus,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

import { generateReviewAction } from "@/app/(app)/dashboard/ai-actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { formatDateShort } from "@/lib/format";
import { REVIEW_STALE_DAYS, type ReviewReadiness } from "@/lib/review-metrics";
import type { AiReview, AiReviewAction, AiReviewContent, AiReviewVerdict } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The stored coaching review.
 *
 * A Client Component because it owns the refresh button, a transition, a toast
 * and the one-shot auto-generate effect. It receives only serialisable props and
 * reaches the model exclusively through the server action — a value import of
 * lib/ai/* here would fail the `server-only` guard at build time.
 *
 * The same component renders on /dashboard (interactive) and /analytics
 * (read-only, canRefresh false), so every affordance is prop-gated rather than
 * assumed.
 */

const AUTO_KEY = "sf.review.auto";

const VERDICT_META: Record<AiReviewVerdict, { label: string; className: string }> = {
  // Colour is never the only channel — the label changes with it.
  on_track: { label: "On track", className: "border-good/35 bg-good/10 text-good" },
  adjust: { label: "Adjust", className: "border-volt/35 bg-volt/10 text-volt" },
  off_track: { label: "Off track", className: "border-critical/35 bg-critical/10 text-critical" },
};

const AREA_META: Record<AiReviewAction["area"], { label: string; icon: LucideIcon }> = {
  nutrition: { label: "Nutrition", icon: UtensilsCrossed },
  training: { label: "Training", icon: Dumbbell },
  tracking: { label: "Tracking", icon: NotebookPen },
};

export function AiReviewCard({
  review,
  content,
  canRefresh,
  autoEligible,
  aiEnabled,
  readiness,
}: {
  review: AiReview | null;
  content: AiReviewContent | null;
  canRefresh: boolean;
  autoEligible: boolean;
  aiEnabled: boolean;
  readiness: ReviewReadiness | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [pending, startGenerating] = useTransition();
  const [, startAuto] = useTransition();

  /**
   * Age is measured against the viewer's own clock, so it is computed after
   * mount rather than during render: a server pass and a client pass either side
   * of midnight would otherwise disagree and trip a hydration mismatch.
   */
  const createdAt = review?.created_at ?? null;
  const [ageDays, setAgeDays] = useState<number | null>(null);
  useEffect(() => {
    if (!createdAt) {
      setAgeDays(null);
      return;
    }
    const elapsed = Date.now() - new Date(createdAt).getTime();
    setAgeDays(Math.max(0, Math.floor(elapsed / 86_400_000)));
  }, [createdAt]);

  const reviewId = review?.id ?? null;

  /**
   * Fire the auto path once per browser session. The sessionStorage key only
   * stops a double-fire inside one tab — the real guard is the server-side
   * cadence check, which is why a failure here is swallowed rather than
   * surfaced: the user did not ask for this and a toast would read as an error
   * they caused.
   */
  useEffect(() => {
    if (!autoEligible) return;

    const key = `${AUTO_KEY}:${reviewId ?? "first"}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private-mode Safari throws on write. Skip rather than fire every mount.
      return;
    }

    startAuto(async () => {
      try {
        const result = await generateReviewAction("auto");
        if (result.ok && !result.unchanged) router.refresh();
      } catch {
        // Leaves the stale card exactly as it was.
      }
    });
  }, [autoEligible, reviewId, router, startAuto]);

  function generate() {
    setError(null);
    startGenerating(async () => {
      try {
        const result = await generateReviewAction("manual");
        if (!result.ok) {
          setError(result.error);
          return;
        }
        if (result.unchanged) {
          toast.info("Nothing has changed", "Your numbers haven't moved since the last review.");
          return;
        }
        toast.success("Review updated", "A fresh read on your last four weeks.");
        router.refresh();
      } catch {
        setError("Could not generate the review. Try again in a moment.");
      }
    });
  }

  // The page decides whether AI exists at all, exactly as nutrition/page.tsx
  // gates <MealCoach/>. This is the second line of that defence.
  if (!aiEnabled) return null;

  // --- Nothing stored yet --------------------------------------------------

  if (!review) {
    if (!readiness) return null; // Read-only surface with no review to show.

    if (!readiness.ready) {
      return <ChecklistCard gaps={readiness.gaps} checkedOn={null} />;
    }

    return (
      <section className="sf-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="sf-eyebrow flex items-center gap-2">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Coach review
          </p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            Four weeks of data — ready for your first review
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
            Weight trend, calorie adherence and per-lift progression, read together.
          </p>
          {error && <ErrorLine message={error} className="mt-3" />}
        </div>
        {canRefresh && (
          <Button
            onClick={generate}
            loading={pending}
            icon={<Sparkles className="size-4" aria-hidden="true" />}
          >
            Generate review
          </Button>
        )}
      </section>
    );
  }

  // --- Stored, but the log was too thin ------------------------------------

  if (review.status === "insufficient") {
    return (
      <ChecklistCard
        gaps={content?.gaps ?? readiness?.gaps ?? []}
        checkedOn={review.period_end}
      />
    );
  }

  // A row written by an older content shape, or one that failed validation.
  // Degrade to something honest rather than throwing inside the dashboard
  // render, which has no error boundary beyond app/error.tsx.
  if (!content) {
    return (
      <section className="sf-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="sf-eyebrow flex items-center gap-2">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Coach review
          </p>
          <p className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">
            Your last review can&apos;t be displayed. Generating a new one will replace it.
          </p>
          {error && <ErrorLine message={error} className="mt-3" />}
        </div>
        {canRefresh && (
          <Button
            onClick={generate}
            loading={pending}
            variant="secondary"
            icon={<RefreshCw className="size-4" aria-hidden="true" />}
          >
            Refresh review
          </Button>
        )}
      </section>
    );
  }

  // --- The review ----------------------------------------------------------

  const verdict = VERDICT_META[content.verdict];
  const stale = staleNote(review, ageDays, autoEligible);

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="sf-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="sf-eyebrow flex items-center gap-2">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Coach review
          </p>
          <h2 className="mt-2 font-display text-[19px] font-semibold leading-snug tracking-tight text-fg sm:text-[21px]">
            {content.headline}
          </h2>
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full border px-2.5 py-1 text-[11.5px] font-medium",
            verdict.className,
          )}
        >
          {verdict.label}
        </span>
      </div>

      {content.assessment && (
        <p className="mt-3 max-w-2xl text-[13.5px] leading-relaxed text-fg-muted">
          {content.assessment}
        </p>
      )}

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <FindingBlock
          label="Nutrition"
          icon={UtensilsCrossed}
          finding={content.nutrition.finding}
          action={content.nutrition.action}
        />
        <FindingBlock
          label="Training"
          icon={Dumbbell}
          finding={content.training.finding}
          action={content.training.action}
          chips={content.training.focusLifts}
        />
      </div>

      {content.actions.length > 0 && (
        <ol className="mt-4 space-y-2">
          {content.actions.map((item, index) => {
            const meta = AREA_META[item.area];
            const Icon = meta.icon;
            return (
              <li
                key={`${item.area}-${index}`}
                className="flex items-start gap-3 rounded-xl border border-line bg-ink-850 p-3.5"
              >
                <Icon
                  className="mt-px size-4 shrink-0 text-fg-faint"
                  aria-hidden="true"
                  strokeWidth={1.85}
                />
                <div className="min-w-0">
                  <p className="sf-eyebrow">{meta.label}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-fg">{item.text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-5 border-t border-line pt-4">
        {stale && (
          <p className="mb-3 flex items-start gap-1.5 text-[12.5px] text-warn">
            <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
            {stale}
          </p>
        )}
        {error && <ErrorLine message={error} className="mb-3" />}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Mandatory. Deleting workouts or meals does not delete an old
              review, so advice computed over a since-emptied window must never
              be able to read as current. */}
          <p className="sf-tabular font-mono text-[11px] leading-relaxed text-fg-faint">
            Based on {formatDateShort(review.period_start)} – {formatDateShort(review.period_end)}
            {ageDays !== null && ` · generated ${describeAge(ageDays)}`}
          </p>
          {canRefresh && (
            <Button
              onClick={generate}
              loading={pending}
              size="sm"
              variant={stale ? "secondary" : "ghost"}
              icon={<RefreshCw className="size-3.5" aria-hidden="true" />}
            >
              Refresh review
            </Button>
          )}
        </div>
      </div>
    </motion.section>
  );
}

// ---------------------------------------------------------------------------
// Sub-surfaces
// ---------------------------------------------------------------------------

/**
 * The honest "log more" state. Deliberately carries no button that could reach
 * the API: there is nothing to review yet, so offering to try would be a lie.
 */
function ChecklistCard({ gaps, checkedOn }: { gaps: string[]; checkedOn: string | null }) {
  return (
    <EmptyState
      icon={Sparkles}
      title="Your first review needs a little more"
      description="Two of these three logs, spread over at least two weeks, and the coach can read your month honestly."
      action={
        <div className="space-y-5">
          {gaps.length > 0 && (
            <ul className="mx-auto max-w-xs space-y-1.5 text-left">
              {gaps.map((gap) => (
                <li key={gap} className="flex items-start gap-2 text-[13px] text-fg-muted">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-fg-faint"
                    aria-hidden="true"
                  />
                  {gap}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink
              href="/nutrition"
              size="sm"
              variant="secondary"
              icon={<UtensilsCrossed className="size-4" aria-hidden="true" strokeWidth={1.85} />}
            >
              Log a meal
            </ButtonLink>
            <ButtonLink
              href="/workouts/new"
              size="sm"
              icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              Start workout
            </ButtonLink>
          </div>

          {checkedOn && (
            <p className="sf-tabular font-mono text-[11px] text-fg-faint">
              Checked {formatDateShort(checkedOn)}
            </p>
          )}
        </div>
      }
    />
  );
}

function FindingBlock({
  label,
  icon: Icon,
  finding,
  action,
  chips,
}: {
  label: string;
  icon: LucideIcon;
  finding: string;
  action: string;
  chips?: string[];
}) {
  if (!finding && !action) return null;

  return (
    <div className="rounded-xl border border-line bg-ink-850 p-3.5">
      <p className="sf-eyebrow flex items-center gap-2">
        <Icon className="size-3.5" aria-hidden="true" strokeWidth={1.85} />
        {label}
      </p>
      {finding && <p className="mt-2 text-[13px] leading-relaxed text-fg">{finding}</p>}
      {action && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">{action}</p>
      )}
      {chips && chips.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li
              key={chip}
              className="rounded-lg border border-line-strong bg-ink-900 px-2 py-1 text-[11.5px] text-fg-muted"
            >
              {chip}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ErrorLine({ message, className }: { message: string; className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 text-[12.5px] text-critical", className)}>
      <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Copy helpers
// ---------------------------------------------------------------------------

/**
 * Why this review may no longer apply.
 *
 * Age comes from the row. A goal switch is inferred rather than passed: the
 * dashboard sets `autoEligible` to `readiness.ready && stale`, and the only way
 * to be stale while still inside the seven-day window is a changed goal.
 */
function staleNote(
  review: AiReview,
  ageDays: number | null,
  autoEligible: boolean,
): string | null {
  if (ageDays !== null && ageDays >= REVIEW_STALE_DAYS) {
    return `This review is ${ageDays} days old — your numbers have had time to move.`;
  }
  if (autoEligible) {
    return `Your goal changed to ${review.goal} since this review was written.`;
  }
  return null;
}

function describeAge(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}
