import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/ui/card";
import { TemplatesPanel } from "@/components/workouts/templates-panel";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getExerciseNames, getWorkoutTemplates } from "@/lib/queries";

export const metadata: Metadata = { title: "Templates" };

export default async function TemplatesPage() {
  await requireOnboardedProfile();
  const [templates, knownExercises, today] = await Promise.all([
    getWorkoutTemplates(),
    getExerciseNames(),
    getToday(),
  ]);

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
        title="Templates"
        description="Blueprints for the sessions you repeat. Start one and every set opens with the weight and reps you actually lifted last time."
      />

      <TemplatesPanel templates={templates} knownExercises={knownExercises} today={today} />
    </div>
  );
}
