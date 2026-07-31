/**
 * Rest targets — the one place "how long should I rest" is decided.
 *
 * Two tables can answer that question: `rest_targets.target_seconds` (the
 * user's saved default for a movement) and
 * `workout_template_exercises.target_rest_seconds` (what a blueprint asks for).
 * Two answers means two sources of truth, so the ladder below is the only
 * reader of either — nothing else in the app may compute a rest target.
 *
 * Pure and client-safe by design: no `server-only`, no next/headers, no
 * Supabase. The live session (a Client Component) and the server page both
 * import it, the same split that keeps aggregate.ts out of queries.ts.
 */

import { normalizeExerciseKey } from "@/lib/exercise-key";
import { formatDuration } from "@/lib/format";
import { EXERCISE_LIBRARY } from "@/lib/reference-data";

/** Matches the CHECK on rest_targets.target_seconds — keep the three in step. */
export const REST_TARGET_MIN = 15;
export const REST_TARGET_MAX = 600;
export const REST_TARGET_FALLBACK = 120;

/** The segmented row in the target dialog: 1:00 · 1:30 · 2:00 · 3:00 · 4:00. */
export const REST_PRESETS: readonly number[] = [60, 90, 120, 180, 240];

/**
 * Group heuristics, in the units lifters actually use: heavy compound work off
 * the floor or under a bar needs three minutes, pressing a little less, and
 * isolation work recovers inside a minute and a half.
 */
const GROUP_REST_SECONDS: Record<string, number> = {
  Legs: 180,
  Back: 180,
  Chest: 150,
  Shoulders: 150,
  Arms: 75,
  Core: 75,
};

const LIBRARY_GROUP_BY_KEY = new Map(
  EXERCISE_LIBRARY.map((exercise) => [normalizeExerciseKey(exercise.name), exercise.group]),
);

/**
 * Round to a whole second and hold inside the column's range. A non-finite
 * input is a bug upstream, not a reason to render NaN into a countdown.
 */
export function clampRestTarget(seconds: number): number {
  if (!Number.isFinite(seconds)) return REST_TARGET_FALLBACK;
  return Math.min(REST_TARGET_MAX, Math.max(REST_TARGET_MIN, Math.round(seconds)));
}

/**
 * What we assume before the user has told us anything. Matching is exact on the
 * normalised key rather than fuzzy: a wrong guess dressed up as a smart one is
 * worse than the honest 120 s fallback, and the target is one tap to change.
 */
export function defaultRestTargetFor(name: string): number {
  const group = LIBRARY_GROUP_BY_KEY.get(normalizeExerciseKey(name));
  if (!group) return REST_TARGET_FALLBACK;
  return GROUP_REST_SECONDS[group] ?? REST_TARGET_FALLBACK;
}

/**
 * The ladder: template → saved default → group heuristic → 120 s.
 *
 * `templateTarget` is only passed while a session started from that template is
 * running, which is the whole reason the two columns can coexist — the template
 * speaks for today's session, `rest_targets` speaks for the movement in
 * general. A non-positive template target means the blueprint never set one
 * (the column allows 0), so it falls through rather than clamping up to 15 s
 * and inventing a rest the user did not ask for.
 */
export function resolveRestTarget(
  name: string,
  saved: Record<string, number>,
  templateTarget?: number | null,
): number {
  if (typeof templateTarget === "number" && Number.isFinite(templateTarget) && templateTarget > 0) {
    return clampRestTarget(templateTarget);
  }

  const savedSeconds = saved[normalizeExerciseKey(name)];
  if (typeof savedSeconds === "number" && Number.isFinite(savedSeconds) && savedSeconds > 0) {
    return clampRestTarget(savedSeconds);
  }

  return clampRestTarget(defaultRestTargetFor(name));
}

export type RestPhase = "running" | "overrun" | "stale";

/**
 * Past this much overrun the lifter has plainly moved on to something else, so
 * the bar de-escalates instead of shouting. The clock keeps measuring.
 */
const REST_STALE_AFTER_SECONDS = 120;

export function restPhase(remainingSeconds: number, targetSeconds: number): RestPhase {
  if (!Number.isFinite(remainingSeconds) || targetSeconds <= 0) return "stale";
  if (remainingSeconds > 0) return "running";
  return -remainingSeconds >= REST_STALE_AFTER_SECONDS ? "stale" : "overrun";
}

/**
 * "2:30" counting down, "+0:14" once it is past zero.
 *
 * The countdown rounds up so it reads 0:01 for the whole of the last second and
 * hits 0:00 exactly at the target; the overrun rounds down so it starts at
 * +0:00 rather than jumping straight to +0:01.
 */
export function formatRestClock(remainingSeconds: number): string {
  if (!Number.isFinite(remainingSeconds)) return formatDuration(0);
  if (remainingSeconds < 0) return `+${formatDuration(Math.floor(-remainingSeconds))}`;
  return formatDuration(Math.ceil(remainingSeconds));
}
