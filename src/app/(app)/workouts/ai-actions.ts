"use server";

import { differenceInCalendarDays } from "date-fns";

import { suggestTraining, type TrainingSuggestion } from "@/lib/ai/coach";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { estimateOneRepMax } from "@/lib/fitness";
import { parseDateOnly } from "@/lib/format";
import { getSessions } from "@/lib/queries";

export type SuggestTrainingAction =
  | { ok: true; data: TrainingSuggestion }
  | { ok: false; error: string };

/**
 * Builds the training context from the user's own history.
 *
 * Only exercise names, relative day offsets and working weights leave the
 * server — no absolute dates, no identifiers. "3 days ago" is enough for the
 * model to reason about recovery without pinning anything to a person.
 */
export async function suggestTrainingAction(): Promise<SuggestTrainingAction> {
  const { profile } = await requireOnboardedProfile();

  const [sessions, today] = await Promise.all([getSessions(10), getToday()]);
  const todayDate = parseDateOnly(today);

  const recentSessions = sessions.slice(0, 6).map((session) => ({
    name: session.name,
    daysAgo: Math.max(
      0,
      differenceInCalendarDays(todayDate, parseDateOnly(session.performed_on)),
    ),
    exercises: (session.workout_exercises ?? []).map((exercise) => exercise.name),
  }));

  // Best working set per exercise, ranked by estimated 1RM so the model gets
  // the most informative lifts rather than the most recent ones.
  const best = new Map<string, { name: string; weightKg: number; reps: number; score: number }>();

  for (const session of sessions) {
    for (const exercise of session.workout_exercises ?? []) {
      for (const set of exercise.workout_sets ?? []) {
        const weightKg = Number(set.weight_kg);
        const reps = Number(set.reps);
        const score = estimateOneRepMax(reps, weightKg);
        if (score <= 0) continue;

        const existing = best.get(exercise.name);
        if (!existing || score > existing.score) {
          best.set(exercise.name, { name: exercise.name, weightKg, reps, score });
        }
      }
    }
  }

  const topLifts = [...best.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(({ name, weightKg, reps }) => ({ name, weightKg, reps }));

  return suggestTraining({ goal: profile.goal, recentSessions, topLifts });
}
