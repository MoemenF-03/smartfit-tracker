import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { LiveSession } from "@/components/workouts/live-session";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getExerciseNames } from "@/lib/queries";

export const metadata: Metadata = { title: "New workout" };

export default async function NewWorkoutPage() {
  await requireOnboardedProfile();
  const [today, knownExercises] = await Promise.all([getToday(), getExerciseNames()]);

  return (
    <div className="space-y-5">
      <Link
        href="/workouts"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Workouts
      </Link>

      <LiveSession today={today} knownExercises={knownExercises} />
    </div>
  );
}
