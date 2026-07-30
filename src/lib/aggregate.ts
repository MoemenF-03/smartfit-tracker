import type { DayTotals, Meal, SessionWithDetail } from "@/lib/types";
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

/** Training volume across an entire session: Σ reps × weight. */
export function sessionVolume(session: SessionWithDetail): number {
  return sumBy(session.workout_exercises ?? [], (exercise) =>
    sumBy(exercise.workout_sets ?? [], (set) => Number(set.reps) * Number(set.weight_kg)),
  );
}

export function sessionSetCount(session: SessionWithDetail): number {
  return sumBy(session.workout_exercises ?? [], (e) => (e.workout_sets ?? []).length);
}
