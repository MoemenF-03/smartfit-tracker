import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ChartLine } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import {
  ExerciseProgress,
  type ExerciseSeries,
} from "@/components/workouts/exercise-progress";
import { requireOnboardedProfile } from "@/lib/auth";
import { estimateOneRepMax } from "@/lib/fitness";
import { getSessions } from "@/lib/queries";

export const metadata: Metadata = { title: "Strength progress" };

export default async function ProgressPage() {
  await requireOnboardedProfile();
  const sessions = await getSessions(200);

  /**
   * Collapse every set into one point per exercise per session: the best
   * estimated 1RM of that day, the heaviest single set, and total volume.
   */
  const byExercise = new Map<string, ExerciseSeries>();

  // getSessions returns newest first; walk it backwards for chronological points.
  for (const session of [...sessions].reverse()) {
    for (const exercise of session.workout_exercises ?? []) {
      const key = exercise.name.trim();
      if (!key) continue;

      let estimatedMax = 0;
      let topWeight = 0;
      let volume = 0;

      for (const set of exercise.workout_sets ?? []) {
        const reps = Number(set.reps);
        const weight = Number(set.weight_kg);
        volume += reps * weight;
        topWeight = Math.max(topWeight, weight);
        estimatedMax = Math.max(estimatedMax, estimateOneRepMax(reps, weight));
      }

      if (estimatedMax <= 0 && volume <= 0) continue;

      const entry = byExercise.get(key) ?? { name: key, sessions: 0, points: [] };
      entry.sessions += 1;
      entry.points.push({ date: session.performed_on, estimatedMax, topWeight, volume });
      byExercise.set(key, entry);
    }
  }

  // Most-trained movements first — that's what people came to look at.
  const series = [...byExercise.values()].sort((a, b) => b.sessions - a.sessions);

  return (
    <div className="space-y-6">
      <Link
        href="/workouts"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Workouts
      </Link>

      <PageHeader
        eyebrow="Training"
        title="Strength progress"
        description="Per-exercise strength curves, normalised across rep ranges so the line means the same thing every session."
      />

      {series.length === 0 ? (
        <EmptyState
          icon={ChartLine}
          title="No lifts to plot yet"
          description="Strength curves need at least one logged session. Record a workout and every movement in it gets its own chart."
          action={<ButtonLink href="/workouts/new">Start a workout</ButtonLink>}
        />
      ) : (
        <ExerciseProgress series={series} />
      )}
    </div>
  );
}
