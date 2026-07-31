import type { Metadata } from "next";

import { DateNavigator } from "@/components/nutrition/date-navigator";
import { DaySummary } from "@/components/nutrition/day-summary";
import { MealCoach } from "@/components/nutrition/meal-coach";
import { MealsPanel } from "@/components/nutrition/meals-panel";
import { WeeklyNutrition } from "@/components/nutrition/weekly-summary";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireOnboardedProfile } from "@/lib/auth";
import { dateRange, getToday, resolveDateParam } from "@/lib/dates";
import { buildPlan } from "@/lib/fitness";
import { formatDateLong } from "@/lib/format";
import { getLocale, getTranslations } from "next-intl/server";

import { totalsFor } from "@/lib/aggregate";
import { getMealTemplates, getMealsBetween, getMealsForDate } from "@/lib/queries";
import type { MealType } from "@/lib/types";
import { sumBy } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nutrition");
  return { title: t("title") };
}

export default async function NutritionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { profile } = await requireOnboardedProfile();
  const params = await searchParams;
  const today = await getToday();
  const date = await resolveDateParam(params.date);
  const [locale, t] = await Promise.all([getLocale(), getTranslations("nutrition")]);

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

  // The 7-day strip always ends on the selected day, so browsing back in time
  // shows the week that led up to it rather than the current one.
  const week = dateRange(date, 7);

  const [meals, weekMeals, templates] = await Promise.all([
    getMealsForDate(date),
    getMealsBetween(week[0]!, week[6]!),
    getMealTemplates(),
  ]);

  const totals = totalsFor(meals);

  // Default the coach to the first slot with nothing in it — usually the meal
  // the user is actually about to eat.
  const suggestedSlot: MealType =
    (["breakfast", "lunch", "dinner", "snack"] as const).find(
      (slot) => !meals.some((meal) => meal.type === slot),
    ) ?? "snack";

  const weekDays = week.map((day) => ({
    date: day,
    calories: sumBy(
      weekMeals.filter((meal) => meal.logged_on === day),
      (meal) => Number(meal.calories),
    ),
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="sf-eyebrow">{t("eyebrow")}</p>
          <h1 className="font-display text-[28px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[34px]">
            {formatDateLong(date, locale)}
          </h1>
        </div>
        <DateNavigator date={date} today={today} />
      </header>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <DaySummary totals={totals} plan={plan} mealCount={meals.length} />
          {isAiConfigured && <MealCoach date={date} defaultSlot={suggestedSlot} />}
        </div>
        <div className="lg:col-span-7">
          <MealsPanel
            meals={meals}
            date={date}
            today={today}
            aiEnabled={isAiConfigured}
            templates={templates}
          />
        </div>
      </div>

      <WeeklyNutrition days={weekDays} targetCalories={plan.targetCalories} />
    </div>
  );
}
