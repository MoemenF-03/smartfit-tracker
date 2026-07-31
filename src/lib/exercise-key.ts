/**
 * Exercise-name identity.
 *
 * User-typed exercise names are the join key for four independent maps — saved
 * rest targets, the template prefill, the last-performance lookup and the
 * review's muscle-group matching. One normaliser, defined here, keeps them in
 * agreement: two near-identical implementations would desync silently the first
 * time someone types "Bench  Press" with a double space, and the failure would
 * be invisible rather than loud.
 */

import { EXERCISE_LIBRARY } from "@/lib/reference-data";

/**
 * The canonical key for an exercise name: trimmed, internal whitespace
 * collapsed, lowercased. This is exactly what `rest_targets.exercise_key`
 * stores, and it is always recomputed server-side rather than accepted from a
 * client.
 */
export function normalizeExerciseKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * The autocomplete pool: everything the user has logged before, then the
 * built-in library minus anything already covered.
 *
 * The dedupe deliberately uses a bare `toLowerCase()` rather than
 * normalizeExerciseKey — it is lifted verbatim from the live session's
 * suggestion list so extracting it stays a no-behaviour-change move. It is a
 * display list, never a lookup key.
 */
export function mergeExercisePool(knownExercises: string[]): string[] {
  return [
    ...knownExercises,
    ...EXERCISE_LIBRARY.map((e) => e.name).filter(
      (libraryName) =>
        !knownExercises.some((known) => known.toLowerCase() === libraryName.toLowerCase()),
    ),
  ];
}
