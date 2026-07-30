import "server-only";

import { buildPlan, type ActivityLevel, type Gender, type Goal } from "@/lib/fitness";
import { createClient } from "@/lib/supabase/server";

export interface PlanStats {
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
}

/**
 * Writes a row to `goal_history` capturing the plan as it stands right now.
 *
 * Called whenever anything that feeds the calculation changes — onboarding, a
 * goal switch, or an edit to the physical stats — so the history reads as a
 * record of decisions rather than a list of goal names.
 */
export async function snapshotPlan(stats: PlanStats, goal: Goal): Promise<void> {
  const plan = buildPlan(
    {
      weightKg: stats.weightKg,
      heightCm: stats.heightCm,
      age: stats.age,
      gender: stats.gender,
      activityLevel: stats.activityLevel,
    },
    goal,
  );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from("goal_history").insert({
    user_id: user.id,
    goal,
    bmr: plan.bmr,
    tdee: plan.tdee,
    target_calories: plan.targetCalories,
    protein_g: plan.proteinG,
    carbs_g: plan.carbsG,
    fats_g: plan.fatsG,
    weight_kg: stats.weightKg,
  });

  // A missing snapshot must never block the user's actual change.
  if (error) console.error("Could not record goal snapshot:", error.message);
}
