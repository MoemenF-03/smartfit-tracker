import type {
  DayTotals,
  Meal,
  MealTemplateItem,
  MealType,
  SessionWithDetail,
} from "@/lib/types";
import { MEAL_TYPES } from "@/lib/types";
import { sumBy } from "@/lib/utils";

/**
 * Pure derivations over already-fetched rows.
 *
 * Separate from `queries.ts` on purpose: that module is `server-only`, while
 * these run in Client Components too (the workout history list, for instance,
 * filters and totals on the client).
 */

/** Sum of a day's meals. */
export function totalsFor(meals: readonly Meal[]): DayTotals {
  return {
    calories: sumBy(meals, (m) => Number(m.calories)),
    proteinG: sumBy(meals, (m) => Number(m.protein_g)),
    carbsG: sumBy(meals, (m) => Number(m.carbs_g)),
    fatsG: sumBy(meals, (m) => Number(m.fats_g)),
  };
}

/**
 * Sum of a meal template's items.
 *
 * Not folded into totalsFor(): the row types only look alike, and widening that
 * signature to a structural union would drop the compiler's guard on the one
 * thing that matters here — every `numeric` column arriving as a string.
 */
export function templateTotals(items: readonly MealTemplateItem[]): DayTotals {
  return {
    calories: sumBy(items, (i) => Number(i.calories)),
    proteinG: sumBy(items, (i) => Number(i.protein_g)),
    carbsG: sumBy(items, (i) => Number(i.carbs_g)),
    fatsG: sumBy(items, (i) => Number(i.fats_g)),
  };
}

/**
 * Template items grouped by slot. Seeded from MEAL_TYPES rather than from the
 * rows, so iteration is always breakfast → lunch → dinner → snack and an empty
 * slot still renders its section.
 */
export function itemsBySlot(
  items: readonly MealTemplateItem[],
): Map<MealType, MealTemplateItem[]> {
  const bySlot = new Map<MealType, MealTemplateItem[]>();
  for (const { value } of MEAL_TYPES) bySlot.set(value, []);
  for (const item of items) {
    const bucket = bySlot.get(item.type);
    if (bucket) bucket.push(item);
    else bySlot.set(item.type, [item]);
  }
  return bySlot;
}

/** Training volume across an entire session: Σ reps × weight. */
export function sessionVolume(session: SessionWithDetail): number {
  return sumBy(session.workout_exercises ?? [], (exercise) =>
    sumBy(exercise.workout_sets ?? [], (set) => Number(set.reps) * Number(set.weight_kg)),
  );
}

export function sessionSetCount(session: SessionWithDetail): number {
  return sumBy(session.workout_exercises ?? [], (e) => (e.workout_sets ?? []).length);
}
