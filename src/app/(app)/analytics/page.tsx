import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Trophy } from "lucide-react";

import {
  CaloriesPanel,
  MacroPanel,
  VolumePanel,
  WeightPanel,
} from "@/components/analytics/panels";
import { RangeSelector } from "@/components/analytics/range-selector";
import { AiReviewCard } from "@/components/dashboard/ai-review-card";
import { PageHeader } from "@/components/ui/card";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireOnboardedProfile } from "@/lib/auth";
import { dateRange, getToday } from "@/lib/dates";
import { buildPlan, estimateOneRepMax } from "@/lib/fitness";
import { formatDateShort, formatNumber } from "@/lib/format";
import {
  getLatestAiReview,
  getMealsBetween,
  getSessionsBetween,
  getWeightLogs,
} from "@/lib/queries";
import { parseReviewContent } from "@/lib/types";
import { sumBy } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("analytics");
  return { title: t("title") };
}

const ALLOWED_RANGES = new Set(["30", "90", "180"]);

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { profile } = await requireOnboardedProfile();
  const params = await searchParams;
  const range = params.range && ALLOWED_RANGES.has(params.range) ? params.range : "30";
  const days = Number(range);
  const [t, locale] = await Promise.all([getTranslations("analytics"), getLocale()]);

  const today = await getToday();
  const window = dateRange(today, days);
  const start = window[0]!;
  const end = window[window.length - 1]!;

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

  const [meals, sessions, weightLogs, review] = await Promise.all([
    getMealsBetween(start, end),
    getSessionsBetween(start, end),
    getWeightLogs(365),
    // The same stored row the dashboard renders. No coverage read here: this
    // surface is read-only and never generates, so it has no use for readiness.
    getLatestAiReview(),
  ]);

  // --- Series ---------------------------------------------------------------

  const weightByDate = new Map(weightLogs.map((log) => [log.logged_on, Number(log.weight_kg)]));
  const weightPoints = window.map((date) => ({ x: date, y: weightByDate.get(date) ?? null }));

  const caloriePoints = window.map((date) => ({
    x: date,
    y: sumBy(
      meals.filter((meal) => meal.logged_on === date),
      (meal) => Number(meal.calories),
    ),
  }));

  const macroPoints = window.map((date) => {
    const dayMeals = meals.filter((meal) => meal.logged_on === date);
    return {
      x: date,
      protein: sumBy(dayMeals, (meal) => Number(meal.protein_g)),
      carbs: sumBy(dayMeals, (meal) => Number(meal.carbs_g)),
      fats: sumBy(dayMeals, (meal) => Number(meal.fats_g)),
    };
  });

  const volumePoints = window.map((date) => ({
    x: date,
    y: sumBy(
      sessions.filter((session) => session.performed_on === date),
      (session) =>
        sumBy(session.workout_exercises ?? [], (exercise) =>
          sumBy(exercise.workout_sets ?? [], (set) => Number(set.reps) * Number(set.weight_kg)),
        ),
    ),
  }));

  // --- Personal records -----------------------------------------------------

  const records = new Map<
    string,
    { name: string; estimatedMax: number; weight: number; reps: number; date: string }
  >();

  for (const session of sessions) {
    for (const exercise of session.workout_exercises ?? []) {
      for (const set of exercise.workout_sets ?? []) {
        const reps = Number(set.reps);
        const weight = Number(set.weight_kg);
        const estimatedMax = estimateOneRepMax(reps, weight);
        if (estimatedMax <= 0) continue;

        const existing = records.get(exercise.name);
        if (!existing || estimatedMax > existing.estimatedMax) {
          records.set(exercise.name, {
            name: exercise.name,
            estimatedMax,
            weight,
            reps,
            date: session.performed_on,
          });
        }
      }
    }
  }

  const topLifts = [...records.values()]
    .sort((a, b) => b.estimatedMax - a.estimatedMax)
    .slice(0, 8);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        action={<RangeSelector value={range} />}
      />

      {/* The prose over the four charts below it. Read-only — refreshing is the
          dashboard's job, and this page must never generate. */}
      {isAiConfigured && review && (
        <section>
          <AiReviewCard
            review={review}
            content={parseReviewContent(review.content)}
            canRefresh={false}
            autoEligible={false}
            aiEnabled={isAiConfigured}
            readiness={null}
          />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <WeightPanel points={weightPoints} />
        <CaloriesPanel points={caloriePoints} target={plan.targetCalories} />
        <MacroPanel points={macroPoints} />
        <VolumePanel points={volumePoints} />
      </div>

      <section className="sf-card overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 sm:px-6">
          <Trophy className="size-4 text-volt" aria-hidden="true" strokeWidth={1.85} />
          <div>
            <p className="sf-eyebrow">{t("records")}</p>
            <h2 className="mt-1 font-display text-[17px] font-semibold tracking-tight text-fg">
              {t("recordsTitle")}
            </h2>
          </div>
        </div>

        {topLifts.length === 0 ? (
          <p className="border-t border-line px-5 py-10 text-center text-[13px] text-fg-muted sm:px-6">
            {t("noRecords", { days })}
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[30rem]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="sf-eyebrow px-5 py-2.5 text-left sm:px-6">
                    {t("exercise")}
                  </th>
                  <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right">
                    {t("bestSet")}
                  </th>
                  <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right">
                    {t("e1rm")}
                  </th>
                  <th scope="col" className="sf-eyebrow px-5 py-2.5 text-right sm:px-6">
                    {t("when")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {topLifts.map((record) => (
                  <tr key={record.name}>
                    <td className="px-5 py-3 text-[13.5px] font-medium text-fg sm:px-6">
                      <bdi>{record.name}</bdi>
                    </td>
                    <td className="sf-tabular px-4 py-3 text-right text-[13.5px] text-fg-muted">
                      {formatNumber(record.weight)} kg × {record.reps}
                    </td>
                    <td className="sf-tabular px-4 py-3 text-right text-[13.5px] font-medium text-fg">
                      {record.estimatedMax} kg
                    </td>
                    <td className="sf-tabular px-5 py-3 text-right text-[12.5px] text-fg-faint sm:px-6">
                      {formatDateShort(record.date, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
