"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getToday } from "@/lib/dates";
import type { ActivityLevel, Gender, Goal } from "@/lib/fitness";
import { snapshotPlan } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

export interface OnboardingInput {
  fullName: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
}

const GENDERS: Gender[] = ["male", "female"];
const LEVELS: ActivityLevel[] = ["sedentary", "light", "moderate", "very", "extra"];
const GOAL_VALUES: Goal[] = ["bulking", "shredding", "maintenance"];

/**
 * Persists the wizard and computes the first plan.
 *
 * The client sends a typed object rather than FormData because the wizard
 * holds everything in state across five steps — but the ranges are still
 * re-checked here, since a server action is a public endpoint.
 */
export async function completeOnboarding(input: OnboardingInput): Promise<ActionResult> {
  const name = input.fullName.trim();

  if (!name) return { ok: false, error: "Name is required." };
  if (!Number.isFinite(input.age) || input.age < 13 || input.age > 100)
    return { ok: false, error: "Age must be between 13 and 100." };
  if (!GENDERS.includes(input.gender)) return { ok: false, error: "Select a valid option." };
  if (!Number.isFinite(input.heightCm) || input.heightCm < 100 || input.heightCm > 250)
    return { ok: false, error: "Height must be between 100 and 250 cm." };
  if (!Number.isFinite(input.weightKg) || input.weightKg < 30 || input.weightKg > 300)
    return { ok: false, error: "Weight must be between 30 and 300 kg." };
  if (!LEVELS.includes(input.activityLevel))
    return { ok: false, error: "Select an activity level." };
  if (!GOAL_VALUES.includes(input.goal)) return { ok: false, error: "Select a goal." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session expired. Sign in again." };

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      full_name: name,
      email: user.email,
      age: Math.round(input.age),
      gender: input.gender,
      height_cm: input.heightCm,
      weight_kg: input.weightKg,
      activity_level: input.activityLevel,
      goal: input.goal,
      onboarded: true,
    })
    .eq("id", user.id);

  if (profileError) return { ok: false, error: `Could not save your profile: ${profileError.message}` };

  // Seed the weight history so the trend chart has a first point.
  const today = await getToday();
  const { error: weightError } = await supabase
    .from("weight_logs")
    .upsert(
      { user_id: user.id, weight_kg: input.weightKg, logged_on: today },
      { onConflict: "user_id,logged_on" },
    );
  if (weightError) console.error("Could not seed weight log:", weightError.message);

  await snapshotPlan(
    {
      age: input.age,
      gender: input.gender,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
      activityLevel: input.activityLevel,
    },
    input.goal,
  );

  revalidatePath("/", "layout");
  redirect("/dashboard");
}
