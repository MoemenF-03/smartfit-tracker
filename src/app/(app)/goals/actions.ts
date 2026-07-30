"use server";

import { revalidatePath } from "next/cache";

import type { Goal } from "@/lib/fitness";
import { snapshotPlan } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Profile } from "@/lib/types";
import { isCompleteProfile } from "@/lib/types";

const GOAL_VALUES: Goal[] = ["bulking", "shredding", "maintenance"];

/**
 * Switches the active goal and records the resulting plan.
 *
 * Changing a goal changes every target in the app, so it is written to
 * `goal_history` as well — the Goals page can then show what the numbers were
 * before, which is the only way to judge whether the switch helped.
 */
export async function changeGoal(goal: Goal): Promise<ActionResult> {
  if (!GOAL_VALUES.includes(goal)) return { ok: false, error: "That isn't a valid goal." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session expired. Sign in again." };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { ok: false, error: "Could not load your profile." };
  }

  const typed = profile as Profile;
  if (typed.goal === goal) return { ok: true };

  const { error } = await supabase.from("profiles").update({ goal }).eq("id", user.id);
  if (error) return { ok: false, error: `Could not change your goal: ${error.message}` };

  if (isCompleteProfile(typed)) {
    await snapshotPlan(
      {
        age: typed.age,
        gender: typed.gender,
        heightCm: Number(typed.height_cm),
        weightKg: Number(typed.weight_kg),
        activityLevel: typed.activity_level,
      },
      goal,
    );
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
