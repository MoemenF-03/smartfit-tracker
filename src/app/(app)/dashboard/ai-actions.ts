"use server";

import { isAiConfigured } from "@/lib/ai/gemini";
import { getTranslations } from "next-intl/server";
import { generateReview } from "@/lib/ai/review";
import { requireOnboardedProfile } from "@/lib/auth";
import { dateRange, getToday } from "@/lib/dates";
import { buildPlan } from "@/lib/fitness";
import {
  getAiReviewCountSince,
  getLatestAiReview,
  getMealsBetween,
  getSessionsBetween,
  getWeightLogs,
} from "@/lib/queries";
import { revalidateReviews } from "@/lib/revalidate";
import {
  assessReadiness,
  buildReviewMetrics,
  coverageFrom,
  MIN_NUTRITION_DAYS,
  MIN_SESSIONS,
  MIN_WEIGH_INS,
  REVIEW_STALE_DAYS,
  REVIEW_WINDOW_DAYS,
  type ReviewReadiness,
} from "@/lib/review-metrics";
import { createClient } from "@/lib/supabase/server";
import type { AiReview, AiReviewContent, AiReviewStatus } from "@/lib/types";

/**
 * The one entry point that may call the review model.
 *
 * Generation NEVER happens during a render. A Server Component render would
 * block TTFB on a 20-second fetch, React is free to render a route more than
 * once, and every `revalidatePath('/', 'layout')` from the profile or goals
 * actions would re-enter it. The dashboard reads one stored row; this action is
 * what writes it.
 *
 * Nothing from the client is trusted except the trigger word, and that word can
 * only ever NARROW what is allowed — claiming 'auto' does not unlock a path
 * 'manual' cannot reach, and neither claim skips the cadence gate below.
 */

export type ReviewTrigger = "auto" | "manual";

export type GenerateReviewAction =
  | {
      ok: true;
      status: AiReviewStatus;
      /**
       * True when the stored review was returned as-is because the numbers and
       * the goal both matched. No row was written and no API call was made.
       */
      unchanged: boolean;
    }
  | { ok: false; error: string };

/** Manual presses inside a rolling window. The row count IS the rate limit. */
const MANUAL_MAX_PER_DAY = 3;
const MANUAL_MAX_PER_WEEK = 6;

const DAY_MS = 86_400_000;

export async function generateReviewAction(
  trigger: ReviewTrigger,
): Promise<GenerateReviewAction> {
  // First, and outside any try/catch: it redirects by throwing NEXT_REDIRECT,
  // and a catch would swallow that and hand a half-onboarded user a bogus error.
  const { user, profile } = await requireOnboardedProfile();

  if (!isAiConfigured) return { ok: false, error: (await getTranslations("ai"))("notConfigured") };

  // An unrecognised word falls back to 'manual', which is the gated path — a
  // garbage value must not land on the cheaper cadence check.
  const kind: ReviewTrigger = trigger === "auto" ? "auto" : "manual";

  const today = await getToday();
  const window = dateRange(today, REVIEW_WINDOW_DAYS);
  const start = window[0]!;
  const end = window[window.length - 1]!;

  const latest = await getLatestAiReview();

  const gate =
    kind === "auto" ? await autoGate(latest, profile.goal) : await manualGate();
  if (gate) return { ok: false, error: gate };

  const [meals, sessions, weightLogs] = await Promise.all([
    getMealsBetween(start, end),
    getSessionsBetween(start, end),
    // 120 rows rather than the window: weightTrend needs whatever weigh-ins
    // exist inside the window, and the list is ordered newest-first server-side.
    getWeightLogs(120),
  ]);

  const plan = buildPlan(
    {
      weightKg: Number(profile.weight_kg),
      heightCm: Number(profile.height_cm),
      age: profile.age,
      gender: profile.gender,
      activityLevel: profile.activity_level,
    },
    profile.goal,
  );

  const metrics = buildReviewMetrics({
    today,
    plan,
    weightLogs,
    meals,
    sessions,
    goal: profile.goal,
  });

  // The biggest quota saver in the feature: identical numbers AND an unchanged
  // goal means the last review is still the right answer. Both fields, not just
  // the digest — a goal switch invalidates advice the numbers agree with.
  if (
    latest &&
    latest.status === "ready" &&
    latest.input_digest === metrics.digest &&
    latest.goal === profile.goal
  ) {
    return { ok: true, status: "ready", unchanged: true };
  }

  // Coverage from rows already in hand rather than a fourth round trip.
  const readiness = assessReadiness(
    coverageFrom({ window, meals, sessions, weightLogs }),
  );

  if (!readiness.ready) {
    // Stored, not just returned, so the card can say when it last checked — and
    // so this counts against the quota the same way a real run does. No Gemini
    // call is made on this path at all.
    const failure = await storeReview({
      userId: user.id,
      status: "insufficient",
      goal: profile.goal,
      start,
      end,
      kind,
      digest: metrics.digest,
      content: insufficientContent(readiness, await getTranslations("coach")),
    });
    if (failure) return { ok: false, error: failure };

    revalidateReviews();
    return { ok: true, status: "insufficient", unchanged: false };
  }

  const result = await generateReview(metrics);
  if (!result.ok) return { ok: false, error: result.error };

  const failure = await storeReview({
    userId: user.id,
    status: "ready",
    goal: profile.goal,
    start,
    end,
    kind,
    digest: metrics.digest,
    content: result.data,
  });
  if (failure) return { ok: false, error: failure };

  revalidateReviews();
  return { ok: true, status: "ready", unchanged: false };
}

// ---------------------------------------------------------------------------
// Cadence and quota
// ---------------------------------------------------------------------------

/**
 * The auto-fire path, which the user did not ask for. It runs only when there
 * is genuinely something new to say: no review at all, one older than a week, or
 * one written under a goal the user has since changed.
 *
 * `Date.now()` here is an instant, not a calendar date — `created_at` is a
 * timestamptz and the comparison is timezone-free, which is why this is not a
 * getToday() question.
 */
async function autoGate(latest: AiReview | null, goal: AiReview["goal"]): Promise<string | null> {
  if (!latest) return null;
  if (latest.goal !== goal) return null;

  const ageMs = Date.now() - new Date(latest.created_at).getTime();
  if (ageMs >= REVIEW_STALE_DAYS * DAY_MS) return null;

  return (await getTranslations("coach"))("stillCurrent");
}

async function manualGate(): Promise<string | null> {
  const t = await getTranslations("coach");
  try {
    const [day, week] = await Promise.all([
      getAiReviewCountSince(new Date(Date.now() - DAY_MS).toISOString()),
      getAiReviewCountSince(new Date(Date.now() - 7 * DAY_MS).toISOString()),
    ]);

    if (day >= MANUAL_MAX_PER_DAY || week >= MANUAL_MAX_PER_WEEK) {
      return t("quotaReached");
    }
    return null;
  } catch {
    // getAiReviewCountSince throws by design: the count IS the rate limit, so an
    // unreadable count fails closed. A retry costs the user nothing; failing
    // open costs them the day's quota.
    return t("quotaUnknown");
  }
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

/** Returns an error message, or null on success. */
async function storeReview(input: {
  userId: string;
  status: AiReviewStatus;
  goal: AiReview["goal"];
  start: string;
  end: string;
  kind: ReviewTrigger;
  digest: string;
  content: AiReviewContent;
}): Promise<string | null> {
  const supabase = await createClient();

  const { error } = await supabase.from("ai_reviews").insert({
    // Always the re-authenticated user — the RLS with-check would reject
    // anything else, and relying on that alone would be sloppy.
    user_id: input.userId,
    status: input.status,
    goal: input.goal,
    period_start: input.start,
    period_end: input.end,
    trigger_kind: input.kind,
    // gemini.ts defaults the model when the env var is unset; recording null
    // rather than duplicating that default keeps this column honest about what
    // was actually configured.
    model: process.env.GEMINI_MODEL?.trim() || null,
    input_digest: input.digest,
    content: input.content,
  });

  return error
    ? (await getTranslations("coach"))("saveFailed", { reason: error.message })
    : null;
}

/**
 * The "not enough logged yet" body, written into a real row so the card can show
 * when it last looked without re-deriving coverage on every dashboard load.
 */
function insufficientContent(
  readiness: ReviewReadiness,
  t: (key: string, values?: Record<string, number>) => string,
): AiReviewContent {
  return {
    headline: t("insufficientHeadline"),
    // Never "on_track": a thin log is not evidence that anything is working.
    verdict: "adjust",
    assessment:
      t("insufficientBody", {
        days: MIN_NUTRITION_DAYS,
        sessions: MIN_SESSIONS,
        weighIns: MIN_WEIGH_INS,
      }),
    nutrition: { finding: "", action: "" },
    training: { finding: "", action: "", focusLifts: [] },
    actions: [],
    confidence: 0,
    gaps: readiness.gaps,
  };
}
