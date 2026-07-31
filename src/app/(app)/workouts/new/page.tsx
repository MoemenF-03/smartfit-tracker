import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { LiveSession } from "@/components/workouts/live-session";
import { isAiConfigured } from "@/lib/ai/gemini";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import {
  getExerciseNames,
  getLastPerformanceByExercise,
  getRestTargets,
  getWorkoutTemplateById,
  getWorkoutTemplates,
} from "@/lib/queries";
import { buildTemplatePrefill } from "@/lib/templates";
import type { TemplatePrefill, TemplateSummary } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("workouts");
  return { title: t("newSession") };
}

export default async function NewWorkoutPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  const tnav = await getTranslations("nav");
  await requireOnboardedProfile();

  const { template: templateParam } = await searchParams;
  const [today, knownExercises, restTargets, templates] = await Promise.all([
    getToday(),
    getExerciseNames(),
    getRestTargets(),
    getWorkoutTemplates(),
  ]);

  // A deleted template or someone else's id comes back null through RLS, and a
  // stale bookmark should open a blank session rather than a 404 — the id is a
  // convenience on this route, never what the route is for.
  let prefill: TemplatePrefill | null = null;
  if (templateParam) {
    const template = await getWorkoutTemplateById(templateParam);
    if (template) {
      const history = await getLastPerformanceByExercise(
        (template.workout_template_exercises ?? []).map((exercise) => exercise.name),
      );
      prefill = buildTemplatePrefill(template, history);
    }
  }

  const summaries: TemplateSummary[] = templates.map((template) => ({
    id: template.id,
    name: template.name,
    exerciseCount: (template.workout_template_exercises ?? []).length,
    lastUsedOn: template.last_used_on,
  }));

  return (
    <div className="space-y-5">
      <Link
        href="/workouts"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {tnav("workouts")}
      </Link>

      <LiveSession
        today={today}
        knownExercises={knownExercises}
        aiEnabled={isAiConfigured}
        restTargets={restTargets}
        prefill={prefill}
        templates={summaries}
      />
    </div>
  );
}
