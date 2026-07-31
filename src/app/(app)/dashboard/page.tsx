import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Dumbbell, Plus, UtensilsCrossed } from "lucide-react";

import { AiReviewCard } from "@/components/dashboard/ai-review-card";
import { GoalStatus } from "@/components/dashboard/goal-status";
import { TodayFuel } from "@/components/dashboard/today-fuel";
import { WeekTraining } from "@/components/dashboard/week-training";
import { WeightTrend } from "@/components/dashboard/weight-trend";
import { ButtonLink } from "@/components/ui/button";
import { SessionRow } from "@/components/workouts/session-row";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireOnboardedProfile } from "@/lib/auth";
import { dateRange, getLocalHour, getToday, weekRange } from "@/lib/dates";
import { buildPlan } from "@/lib/fitness";
import { getLocale, getTranslations } from "next-intl/server";

import { firstName, formatDateLong, greetingKeyFor } from "@/lib/format";
import { totalsFor } from "@/lib/aggregate";
import {
  getLatestAiReview,
  getMealsForDate,
  getReviewCoverage,
  getSessions,
  getSessionsBetween,
  getWeightLogs,
} from "@/lib/queries";
import {
  assessReadiness,
  REVIEW_STALE_DAYS,
  REVIEW_WINDOW_DAYS,
} from "@/lib/review-metrics";
import { parseReviewContent } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("dashboard");
  return { title: t("title") };
}

export default async function DashboardPage() {
  const { profile } = await requireOnboardedProfile();
  const today = await getToday();
  const hour = await getLocalHour();
  const week = weekRange(today);
  const [locale, t] = await Promise.all([getLocale(), getTranslations("dashboard")]);
  const reviewSpan = dateRange(today, REVIEW_WINDOW_DAYS);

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

  // Independent reads — fire them together rather than in a waterfall.
  const [meals, weekSessions, weightLogs, recentSessions, review, coverage] = await Promise.all([
    getMealsForDate(today),
    getSessionsBetween(week.start, week.end),
    getWeightLogs(60),
    getSessions(3),
    getLatestAiReview(),
    // Coverage, not the rows: three single-column reads. getSessionsBetween over
    // 28 days would drag every set of every session into a page that only needs
    // to know whether there is enough logged to review.
    getReviewCoverage(reviewSpan[0]!, today),
  ]);

  const totals = totalsFor(meals);

  // All pure. Generation happens in the server action, never during a render —
  // this page would otherwise block TTFB on a 20-second fetch.
  const reviewContent = review ? parseReviewContent(review.content) : null;
  const readiness = assessReadiness(coverage);
  // Elapsed milliseconds against a timestamptz, which is an instant rather than
  // a calendar date — no timezone is involved, so getToday() has no part in it.
  const reviewIsStale =
    !review ||
    review.goal !== profile.goal ||
    Date.now() - new Date(review.created_at).getTime() >= REVIEW_STALE_DAYS * 86_400_000;
  const autoEligible = isAiConfigured && readiness.ready && reviewIsStale;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="sf-eyebrow flex items-center gap-2">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {formatDateLong(today, locale)}
          </p>
          <h1 className="font-display text-[28px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[34px]">
            {/*
              * <bdi> isolates the name's own direction: a Latin name inside an
              * Arabic sentence otherwise drags neighbouring punctuation to the
              * wrong side. The trailing full stop is gone for the same reason —
              * it is decoration in English and an artefact in Arabic.
              */}
            {t(greetingKeyFor(hour))}, <bdi>{firstName(profile.full_name)}</bdi>
          </h1>
        </div>

        <div className="flex gap-2">
          <ButtonLink
            href="/workouts/new"
            icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
          >
            {t("startWorkout")}
          </ButtonLink>
          <ButtonLink
            href="/nutrition"
            variant="secondary"
            icon={<UtensilsCrossed className="size-4" aria-hidden="true" strokeWidth={1.85} />}
          >
            {t("logMeal")}
          </ButtonLink>
        </div>
      </header>

      {/* Its own section, deliberately a sibling of the 12-column grid rather
          than a cell in it: this is the "what should I change" answer and it
          belongs above the tiles, not buried among them. */}
      {isAiConfigured && (
        <section>
          <AiReviewCard
            review={review}
            content={reviewContent}
            canRefresh
            autoEligible={autoEligible}
            aiEnabled={isAiConfigured}
            readiness={readiness}
          />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TodayFuel
            totals={totals}
            targetCalories={plan.targetCalories}
            proteinTarget={plan.proteinG}
            carbsTarget={plan.carbsG}
            fatsTarget={plan.fatsG}
          />
        </div>
        <div className="lg:col-span-5">
          <GoalStatus plan={plan} consumedCalories={totals.calories} />
        </div>

        <div className="lg:col-span-5">
          <WeekTraining sessions={weekSessions} days={week.days} />
        </div>
        <div className="lg:col-span-7">
          <WeightTrend logs={weightLogs} goal={profile.goal} />
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("recentSessions")}
          </h2>
          {recentSessions.length > 0 && (
            <Link
              href="/workouts"
              className="text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
            >
              {t("viewAll")}
            </Link>
          )}
        </div>

        {recentSessions.length === 0 ? (
          <div className="sf-card flex flex-col items-center px-6 py-10 text-center">
            <Dumbbell className="size-5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
            <p className="mt-3 text-[13.5px] font-medium text-fg">{t("logStartsEmpty")}</p>
            <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-fg-muted">
              {t("logStartsEmptyBody")}
            </p>
            <ButtonLink href="/workouts/new" size="sm" className="mt-5">
              {t("startFirstWorkout")}
            </ButtonLink>
          </div>
        ) : (
          <div className="space-y-2">
            {recentSessions.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
