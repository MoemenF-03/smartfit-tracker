/**
 * The science layer.
 *
 * Every number the app shows about energy and macros comes from this file and
 * nowhere else — one source of truth so the dashboard, goals page and
 * onboarding wizard can never disagree with each other.
 */

export type Gender = "male" | "female";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very" | "extra";
export type Goal = "bulking" | "shredding" | "maintenance";

/** TDEE = BMR × multiplier. */
export const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

/** kcal added to (or removed from) TDEE to hit the goal. */
export const GOAL_CALORIE_DELTA: Record<Goal, number> = {
  bulking: 300,
  shredding: -500,
  maintenance: 0,
};

/** Grams of protein per kg of bodyweight. */
export const PROTEIN_G_PER_KG = 2;
/** Share of target calories that comes from fat. */
export const FAT_CALORIE_SHARE = 0.25;

export const KCAL_PER_G = { protein: 4, carbs: 4, fats: 9 } as const;

export interface BodyStats {
  weightKg: number;
  heightCm: number;
  age: number;
  gender: Gender;
  activityLevel: ActivityLevel;
}

export interface MacroTargets {
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

export interface FitnessPlan extends MacroTargets {
  bmr: number;
  tdee: number;
  targetCalories: number;
  /** Signed difference from TDEE — negative in a cut, positive in a bulk. */
  calorieDelta: number;
  goal: Goal;
}

/**
 * Basal Metabolic Rate — Mifflin-St Jeor.
 *   male:   (10 × kg) + (6.25 × cm) − (5 × age) + 5
 *   female: (10 × kg) + (6.25 × cm) − (5 × age) − 161
 */
export function calculateBMR({
  weightKg,
  heightCm,
  age,
  gender,
}: Pick<BodyStats, "weightKg" | "heightCm" | "age" | "gender">): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(gender === "male" ? base + 5 : base - 161);
}

/** Total Daily Energy Expenditure — BMR scaled by how much you move. */
export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

/** Bulking = TDEE + 300 · Shredding = TDEE − 500 · Maintenance = TDEE. */
export function calculateTargetCalories(tdee: number, goal: Goal): number {
  return Math.round(tdee + GOAL_CALORIE_DELTA[goal]);
}

/**
 * Macro split.
 *   protein → 2 g/kg bodyweight (×4 kcal)
 *   fats    → 25% of target calories (÷9 kcal)
 *   carbs   → whatever calories are left (÷4 kcal)
 *
 * Carbs are floored at 0: at very low targets with a heavy athlete, protein +
 * fat can theoretically exceed the budget, and a negative carb target would be
 * nonsense on a plate and on a chart.
 */
export function calculateMacros(targetCalories: number, weightKg: number): MacroTargets {
  const proteinG = Math.round(weightKg * PROTEIN_G_PER_KG);
  const proteinKcal = proteinG * KCAL_PER_G.protein;

  const fatKcal = targetCalories * FAT_CALORIE_SHARE;
  const fatsG = Math.round(fatKcal / KCAL_PER_G.fats);

  const remainingKcal = targetCalories - proteinKcal - fatsG * KCAL_PER_G.fats;
  const carbsG = Math.max(0, Math.round(remainingKcal / KCAL_PER_G.carbs));

  return { proteinG, carbsG, fatsG };
}

/** The whole plan in one call — used everywhere a target is displayed. */
export function buildPlan(stats: BodyStats, goal: Goal): FitnessPlan {
  const bmr = calculateBMR(stats);
  const tdee = calculateTDEE(bmr, stats.activityLevel);
  const targetCalories = calculateTargetCalories(tdee, goal);
  const macros = calculateMacros(targetCalories, stats.weightKg);

  return {
    bmr,
    tdee,
    targetCalories,
    calorieDelta: targetCalories - tdee,
    goal,
    ...macros,
  };
}

/** Total kcal implied by a set of macros — used to sanity-check logged meals. */
export function caloriesFromMacros({ proteinG, carbsG, fatsG }: MacroTargets): number {
  return Math.round(
    proteinG * KCAL_PER_G.protein + carbsG * KCAL_PER_G.carbs + fatsG * KCAL_PER_G.fats,
  );
}

/**
 * Macros expressed per 100 g — the form every food figure is stored and
 * reasoned about in, so a portion size never becomes part of a cache key.
 */
export interface Per100gMacros {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

/**
 * Scale a per-100 g figure to an actual portion.
 *
 * One rounding contract for the whole app: whole kilocalories (nobody plates
 * 0.4 kcal) and one decimal place on the macros, which is exactly what
 * `numeric(6,1)` stores — so what the dialog shows is what the database keeps.
 * It lives here rather than in lib/ai so the add-meal dialog can call it: that
 * file is a Client Component and can never import a `server-only` module.
 *
 * A non-positive or non-finite quantity returns zeros rather than NaN, because
 * an empty quantity box is a normal intermediate state while typing.
 */
export function scaleMacrosPer100g(per100: Per100gMacros, grams: number): Per100gMacros {
  if (!Number.isFinite(grams) || grams <= 0) {
    return { calories: 0, proteinG: 0, carbsG: 0, fatsG: 0 };
  }
  const factor = grams / 100;
  return {
    calories: whole(per100.calories * factor),
    proteinG: oneDp(per100.proteinG * factor),
    carbsG: oneDp(per100.carbsG * factor),
    fatsG: oneDp(per100.fatsG * factor),
  };
}

function whole(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}

function oneDp(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
}

/** Training volume, the standard load metric: Σ reps × weight. */
export function setVolume(reps: number, weightKg: number): number {
  return reps * weightKg;
}

/**
 * Estimated 1-rep max — Epley. Used to rank "strongest lifts" fairly across
 * different rep ranges (a heavy triple beats a light set of twenty).
 */
export function estimateOneRepMax(reps: number, weightKg: number): number {
  if (reps <= 0 || weightKg <= 0) return 0;
  if (reps === 1) return weightKg;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

// ---------------------------------------------------------------------------
// Presentation metadata for the enums — kept next to the math so a new
// activity level or goal is a one-file change.
// ---------------------------------------------------------------------------

export const ACTIVITY_LEVELS: {
  value: ActivityLevel;
  /**
   * Reference English, NOT rendered. Every screen translates through
   * `t(activity.${value})` in the `activity` namespace; these stay because a
   * bare 1.375 says nothing about what it models, and the multipliers are the
   * reason this file exists. Changing one here changes no pixel — edit
   * messages/*.json for that.
   */
  label: string;
  description: string;
  multiplier: number;
}[] = [
  {
    value: "sedentary",
    label: "Sedentary",
    description: "Desk job, little or no exercise",
    multiplier: 1.2,
  },
  {
    value: "light",
    label: "Lightly active",
    description: "Light training 1–3 days a week",
    multiplier: 1.375,
  },
  {
    value: "moderate",
    label: "Moderately active",
    description: "Moderate training 3–5 days a week",
    multiplier: 1.55,
  },
  {
    value: "very",
    label: "Very active",
    description: "Hard training 6–7 days a week",
    multiplier: 1.725,
  },
  {
    value: "extra",
    label: "Extra active",
    description: "Physical job or two-a-day sessions",
    multiplier: 1.9,
  },
];

export const GOALS: {
  value: Goal;
  /** Reference English, NOT rendered — see the note on ACTIVITY_LEVELS. */
  label: string;
  tagline: string;
  description: string;
  /** The whole contract: kcal added to or removed from TDEE. */
  delta: number;
}[] = [
  {
    value: "bulking",
    label: "Bulking",
    tagline: "Build mass",
    description: "A controlled surplus to add muscle with minimal fat gain.",
    delta: 300,
  },
  {
    value: "shredding",
    label: "Shredding",
    tagline: "Cut fat",
    description: "An aggressive but sustainable deficit — roughly 0.5 kg a week.",
    delta: -500,
  },
  {
    value: "maintenance",
    label: "Maintenance",
    tagline: "Hold steady",
    description: "Eat at expenditure. Recomposition, performance, or a diet break.",
    delta: 0,
  },
];

export function goalMeta(goal: Goal) {
  // The list is exhaustive over the Goal union, so this always resolves.
  return GOALS.find((g) => g.value === goal) ?? GOALS[2]!;
}

export function activityMeta(level: ActivityLevel) {
  return ACTIVITY_LEVELS.find((a) => a.value === level) ?? ACTIVITY_LEVELS[0]!;
}
