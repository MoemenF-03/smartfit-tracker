"use server";

import { totalsFor } from "@/lib/aggregate";
import { getTranslations } from "next-intl/server";
import { suggestMeals, type MealSuggestion } from "@/lib/ai/coach";
import { estimateFood, type FoodMacros } from "@/lib/ai/nutrition";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday, resolveDateParam } from "@/lib/dates";
import { buildPlan } from "@/lib/fitness";
import { getMealsForDate } from "@/lib/queries";
import type { MealType } from "@/lib/types";

/**
 * Server actions are public endpoints — every one of these re-authenticates
 * rather than trusting anything the client sends. The remaining-macro figures
 * used for suggestions are recomputed here from the database for the same
 * reason: a client could otherwise ask for a 9000 kcal meal plan.
 */

export type EstimateAction =
  | { ok: true; data: FoodMacros }
  | { ok: false; error: string };

export async function estimateFoodAction(
  food: string,
  grams: number,
): Promise<EstimateAction> {
  await requireOnboardedProfile();

  if (typeof food !== "string" || typeof grams !== "number") {
    return { ok: false, error: (await getTranslations("ai"))("foodAndQuantity") };
  }

  return estimateFood(food, grams);
}

export type SuggestMealsAction =
  | { ok: true; data: MealSuggestion[] }
  | { ok: false; error: string };

export async function suggestMealsAction(
  mealType: MealType,
  dateParam?: string,
): Promise<SuggestMealsAction> {
  const { profile } = await requireOnboardedProfile();

  const date = await resolveDateParam(dateParam);
  const today = await getToday();
  if (date > today) return { ok: false, error: (await getTranslations("ai"))("futureDate") };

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

  const totals = totalsFor(await getMealsForDate(date));

  return suggestMeals({
    remainingCalories: plan.targetCalories - totals.calories,
    remainingProteinG: Math.max(0, plan.proteinG - totals.proteinG),
    remainingCarbsG: Math.max(0, plan.carbsG - totals.carbsG),
    remainingFatsG: Math.max(0, plan.fatsG - totals.fatsG),
    goal: profile.goal,
    mealType,
  });
}
