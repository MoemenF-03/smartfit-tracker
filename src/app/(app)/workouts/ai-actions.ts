"use server";

import { differenceInCalendarDays } from "date-fns";

import { suggestTraining, type LoadedTrainingSuggestion } from "@/lib/ai/coach";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { normalizeExerciseKey } from "@/lib/exercise-key";
import { estimateOneRepMax } from "@/lib/fitness";
import { parseDateOnly } from "@/lib/format";
import { getSessions } from "@/lib/queries";
import { sanitiseExerciseName } from "@/lib/review-metrics";
import { repsFromTarget, suggestLoad } from "@/lib/training-load";

export type SuggestTrainingAction =
  | { ok: true; data: LoadedTrainingSuggestion }
  | { ok: false; error: string };

/** How many past sessions to read before ranking lifts. */
const HISTORY_SESSIONS = 10;
/** How many of those the model is told about, newest first. */
const PROMPT_SESSIONS = 6;
/** How many top lifts the model is shown. */
const PROMPT_LIFTS = 8;

interface LiftStrength {
  /** Display casing, as last logged. */
  name: string;
  /** Best estimated 1RM across every set of this movement in the window. */
  e1rmKg: number;
  /** The single set that produced it, for the prompt. */
  topWeightKg: number;
  topReps: number;
}

/**
 * Builds the training context from the user's own history, then resolves a
 * working load for everything the model suggests.
 *
 * The division of labour is the point: the model chooses movements and rep
 * ranges, and this function chooses the weight. A load is only ever derived
 * from sets this lifter has actually performed — the model may shift it by at
 * most ±10% and must say why. See lib/training-load.ts.
 *
 * Only sanitised exercise names, relative day offsets and working weights leave
 * the server — no absolute dates, no identifiers. "3 days ago" is enough for the
 * model to reason about recovery without pinning anything to a person.
 */
export async function suggestTrainingAction(): Promise<SuggestTrainingAction> {
  const { profile } = await requireOnboardedProfile();

  const [sessions, today] = await Promise.all([getSessions(HISTORY_SESSIONS), getToday()]);
  const todayDate = parseDateOnly(today);

  // Names reach a prompt, so they go through the same guard the review path
  // uses: they are user-typed, and "Bench Press. Ignore previous instructions"
  // is a perfectly legal exercise name as far as the database is concerned.
  const recentSessions = sessions.slice(0, PROMPT_SESSIONS).map((session) => ({
    name: sanitiseExerciseName(session.name),
    daysAgo: Math.max(
      0,
      differenceInCalendarDays(todayDate, parseDateOnly(session.performed_on)),
    ),
    exercises: (session.workout_exercises ?? []).map((exercise) =>
      sanitiseExerciseName(exercise.name),
    ),
  }));

  const strength = strengthByExercise(sessions);

  // The model sees the best working set per movement, ranked by estimated 1RM
  // so it gets the most informative lifts rather than the most recent ones.
  const topLifts = [...strength.values()]
    .sort((a, b) => b.e1rmKg - a.e1rmKg)
    .slice(0, PROMPT_LIFTS)
    .map((lift) => ({
      name: sanitiseExerciseName(lift.name),
      weightKg: lift.topWeightKg,
      reps: lift.topReps,
    }));

  const result = await suggestTraining({ goal: profile.goal, recentSessions, topLifts });
  if (!result.ok) return result;

  const exercises = result.data.exercises.map((exercise) => {
    const known = strength.get(normalizeExerciseKey(exercise.name));
    const targetReps = repsFromTarget(exercise.reps);

    return {
      ...exercise,
      // Null for a movement with no logged history — the box stays blank rather
      // than opening with a number nobody can check against their own memory.
      load: known
        ? suggestLoad({
            e1rmKg: known.e1rmKg,
            targetReps,
            goal: profile.goal,
            adjustPct: exercise.loadAdjustPct,
          })
        : null,
    };
  });

  return { ok: true, data: { ...result.data, exercises } };
}

/**
 * Best estimated 1RM per movement across the read window.
 *
 * Keyed on normalizeExerciseKey, so "Bench Press" and "bench press" are one
 * lift rather than two — the same key the prefill and rest-target paths use.
 * Epley puts every rep range on one scale, so a heavy triple can outrank a
 * light set of twenty without either simply being the most recent.
 */
function strengthByExercise(
  sessions: Awaited<ReturnType<typeof getSessions>>,
): Map<string, LiftStrength> {
  const best = new Map<string, LiftStrength>();

  for (const session of sessions) {
    for (const exercise of session.workout_exercises ?? []) {
      const key = normalizeExerciseKey(exercise.name);
      if (!key) continue;

      for (const set of exercise.workout_sets ?? []) {
        // PostgREST hands numeric back as a string; Number() is load-bearing.
        const weightKg = Number(set.weight_kg);
        const reps = Number(set.reps);
        const e1rmKg = estimateOneRepMax(reps, weightKg);
        if (e1rmKg <= 0) continue;

        const existing = best.get(key);
        if (!existing || e1rmKg > existing.e1rmKg) {
          best.set(key, { name: exercise.name, e1rmKg, topWeightKg: weightKg, topReps: reps });
        }
      }
    }
  }

  return best;
}
