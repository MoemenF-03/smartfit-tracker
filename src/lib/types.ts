import type { ActivityLevel, Gender, Goal } from "@/lib/fitness";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

/** `public.profiles` */
export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  age: number | null;
  gender: Gender | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal: Goal;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * A profile that has been through onboarding — every stat needed by the
 * calculations is guaranteed non-null. Narrow with `isCompleteProfile`.
 */
export interface CompleteProfile extends Profile {
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  activity_level: ActivityLevel;
}

export function isCompleteProfile(p: Profile | null): p is CompleteProfile {
  return (
    !!p &&
    p.age !== null &&
    p.gender !== null &&
    p.height_cm !== null &&
    p.weight_kg !== null &&
    p.activity_level !== null
  );
}

/** `public.weight_logs` */
export interface WeightLog {
  id: string;
  user_id: string;
  weight_kg: number;
  logged_on: string;
  note: string | null;
  created_at: string;
}

/** `public.workout_sessions` */
export interface WorkoutSession {
  id: string;
  user_id: string;
  name: string;
  performed_on: string;
  duration_seconds: number;
  notes: string | null;
  created_at: string;
}

/** `public.workout_exercises` */
export interface WorkoutExercise {
  id: string;
  session_id: string;
  user_id: string;
  name: string;
  position: number;
  created_at: string;
}

/** `public.workout_sets` */
export interface WorkoutSet {
  id: string;
  exercise_id: string;
  user_id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  rest_seconds: number;
  created_at: string;
}

/** A session joined with its exercises and their sets. */
export interface SessionWithDetail extends WorkoutSession {
  workout_exercises: (WorkoutExercise & { workout_sets: WorkoutSet[] })[];
}

/** `public.meals` */
export interface Meal {
  id: string;
  user_id: string;
  name: string;
  type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  logged_on: string;
  created_at: string;
}

/** `public.goal_history` */
export interface GoalHistoryEntry {
  id: string;
  user_id: string;
  goal: Goal;
  bmr: number;
  tdee: number;
  target_calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  weight_kg: number;
  created_at: string;
}

/** Sum of a day's meals. */
export interface DayTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

/** The shape every server action returns, so forms can render errors uniformly. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];
