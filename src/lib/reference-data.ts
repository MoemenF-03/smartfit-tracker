/**
 * Static reference data — the app's built-in libraries, not user data.
 *
 * `EXERCISE_LIBRARY` feeds the exercise-name autocomplete; `FOOD_LIBRARY` feeds
 * the meal quick-add. Both are starting points the user edits before saving,
 * exactly like the food database in any tracker. Nutrition figures are typical
 * values for the stated serving and are rounded.
 *
 * Every preset also carries `servingGrams`, the weight of the serving its
 * numbers describe, so a preset can be rescaled to whatever the user actually
 * put on the plate. The authored per-serving figures stay the source of truth —
 * `presetPer100g()` derives from them rather than the other way round, and
 * `scalePreset()` short-circuits at the default serving so picking a preset and
 * not touching the quantity returns the exact numbers written below.
 */

import { scaleMacrosPer100g, type Per100gMacros } from "@/lib/fitness";

export const EXERCISE_LIBRARY: { name: string; group: string }[] = [
  // Chest
  { name: "Barbell Bench Press", group: "Chest" },
  { name: "Incline Dumbbell Press", group: "Chest" },
  { name: "Cable Fly", group: "Chest" },
  { name: "Dips", group: "Chest" },
  // Back
  { name: "Deadlift", group: "Back" },
  { name: "Pull-Up", group: "Back" },
  { name: "Barbell Row", group: "Back" },
  { name: "Lat Pulldown", group: "Back" },
  { name: "Seated Cable Row", group: "Back" },
  { name: "T-Bar Row", group: "Back" },
  // Legs
  { name: "Back Squat", group: "Legs" },
  { name: "Front Squat", group: "Legs" },
  { name: "Romanian Deadlift", group: "Legs" },
  { name: "Leg Press", group: "Legs" },
  { name: "Bulgarian Split Squat", group: "Legs" },
  { name: "Leg Extension", group: "Legs" },
  { name: "Lying Leg Curl", group: "Legs" },
  { name: "Standing Calf Raise", group: "Legs" },
  // Shoulders
  { name: "Overhead Press", group: "Shoulders" },
  { name: "Dumbbell Shoulder Press", group: "Shoulders" },
  { name: "Lateral Raise", group: "Shoulders" },
  { name: "Face Pull", group: "Shoulders" },
  { name: "Rear Delt Fly", group: "Shoulders" },
  // Arms
  { name: "Barbell Curl", group: "Arms" },
  { name: "Incline Dumbbell Curl", group: "Arms" },
  { name: "Hammer Curl", group: "Arms" },
  { name: "Triceps Pushdown", group: "Arms" },
  { name: "Skull Crusher", group: "Arms" },
  { name: "Close-Grip Bench Press", group: "Arms" },
  // Core
  { name: "Hanging Leg Raise", group: "Core" },
  { name: "Cable Crunch", group: "Core" },
  { name: "Plank", group: "Core" },
  { name: "Ab Wheel Rollout", group: "Core" },
];

export interface FoodPreset {
  name: string;
  serving: string;
  /** Weight of the serving described above — what the macros below are for. */
  servingGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export const FOOD_LIBRARY: FoodPreset[] = [
  { name: "Chicken breast", serving: "150 g cooked", servingGrams: 150, calories: 248, protein: 46, carbs: 0, fats: 5 },
  { name: "Lean beef mince 5%", serving: "150 g cooked", servingGrams: 150, calories: 260, protein: 40, carbs: 0, fats: 11 },
  { name: "Salmon fillet", serving: "150 g cooked", servingGrams: 150, calories: 312, protein: 34, carbs: 0, fats: 19 },
  { name: "Whole eggs", serving: "3 large", servingGrams: 150, calories: 234, protein: 19, carbs: 2, fats: 16 },
  { name: "Egg whites", serving: "200 g", servingGrams: 200, calories: 104, protein: 22, carbs: 1, fats: 0 },
  { name: "Greek yoghurt 0%", serving: "200 g", servingGrams: 200, calories: 118, protein: 20, carbs: 8, fats: 0 },
  { name: "Whey protein", serving: "1 scoop / 30 g", servingGrams: 30, calories: 120, protein: 24, carbs: 3, fats: 2 },
  { name: "Cottage cheese", serving: "200 g", servingGrams: 200, calories: 196, protein: 24, carbs: 7, fats: 8 },
  { name: "Tuna in water", serving: "1 tin / 145 g", servingGrams: 145, calories: 160, protein: 36, carbs: 0, fats: 1 },
  { name: "Tofu firm", serving: "150 g", servingGrams: 150, calories: 173, protein: 18, carbs: 4, fats: 10 },
  { name: "White rice", serving: "200 g cooked", servingGrams: 200, calories: 260, protein: 5, carbs: 56, fats: 1 },
  { name: "Basmati rice", serving: "200 g cooked", servingGrams: 200, calories: 242, protein: 5, carbs: 52, fats: 1 },
  { name: "Oats", serving: "80 g dry", servingGrams: 80, calories: 303, protein: 11, carbs: 50, fats: 6 },
  { name: "Sweet potato", serving: "250 g baked", servingGrams: 250, calories: 225, protein: 4, carbs: 52, fats: 0 },
  { name: "Wholemeal bread", serving: "2 slices", servingGrams: 76, calories: 190, protein: 8, carbs: 32, fats: 3 },
  { name: "Pasta", serving: "200 g cooked", servingGrams: 200, calories: 310, protein: 11, carbs: 62, fats: 2 },
  { name: "Banana", serving: "1 medium", servingGrams: 118, calories: 105, protein: 1, carbs: 27, fats: 0 },
  { name: "Apple", serving: "1 medium", servingGrams: 182, calories: 95, protein: 0, carbs: 25, fats: 0 },
  { name: "Blueberries", serving: "150 g", servingGrams: 150, calories: 86, protein: 1, carbs: 21, fats: 0 },
  { name: "Broccoli", serving: "200 g steamed", servingGrams: 200, calories: 70, protein: 6, carbs: 14, fats: 1 },
  { name: "Mixed salad + olive oil", serving: "1 bowl", servingGrams: 150, calories: 180, protein: 3, carbs: 8, fats: 15 },
  { name: "Almonds", serving: "30 g", servingGrams: 30, calories: 174, protein: 6, carbs: 6, fats: 15 },
  { name: "Peanut butter", serving: "2 tbsp / 32 g", servingGrams: 32, calories: 190, protein: 8, carbs: 6, fats: 16 },
  { name: "Avocado", serving: "1/2 medium", servingGrams: 100, calories: 160, protein: 2, carbs: 9, fats: 15 },
  { name: "Olive oil", serving: "1 tbsp", servingGrams: 14, calories: 119, protein: 0, carbs: 0, fats: 14 },
  { name: "Dark chocolate 85%", serving: "25 g", servingGrams: 25, calories: 145, protein: 2, carbs: 8, fats: 12 },
];

/**
 * A preset's macros per 100 g.
 *
 * Deliberately unrounded: chicken breast is 165.333 kcal/100 g, and rounding
 * that to 165 before scaling costs 3 kcal at 900 g. Rounding happens once, at
 * the end, inside scaleMacrosPer100g().
 */
export function presetPer100g(food: FoodPreset): Per100gMacros {
  const factor = 100 / food.servingGrams;
  return {
    calories: food.calories * factor,
    proteinG: food.protein * factor,
    carbsG: food.carbs * factor,
    fatsG: food.fats * factor,
  };
}

/**
 * A preset scaled to an arbitrary weight.
 *
 * The default serving returns the authored integers verbatim rather than a
 * round trip through per-100 g arithmetic — picking "Banana" and leaving the
 * quantity alone must show 105 kcal, not 105 kcal that happens to survive two
 * roundings today and might not after the next edit.
 */
export function scalePreset(food: FoodPreset, grams: number): Per100gMacros {
  if (grams === food.servingGrams) {
    return {
      calories: food.calories,
      proteinG: food.protein,
      carbsG: food.carbs,
      fatsG: food.fats,
    };
  }
  return scaleMacrosPer100g(presetPer100g(food), grams);
}

/** Suggested session names for the new-workout screen. */
export const SESSION_TEMPLATES = [
  "Push Day",
  "Pull Day",
  "Leg Day",
  "Upper Body",
  "Lower Body",
  "Full Body",
  "Chest & Triceps",
  "Back & Biceps",
  "Shoulders & Arms",
];
