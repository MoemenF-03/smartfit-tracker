import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/ui/card";
import { TemplatesPanel } from "@/components/workouts/templates-panel";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getExerciseNames, getWorkoutTemplates } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("workouts");
  return { title: t("templatesTitle") };
}

export default async function TemplatesPage() {
  await requireOnboardedProfile();
  const t = await getTranslations("workouts");
  const tnav = await getTranslations("nav");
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
        {tnav("workouts")}
      </Link>

      <PageHeader
        eyebrow={t("trainingEyebrow")}
        title={t("templatesTitle")}
        description={t("templatesSubtitle")}
      />

      <TemplatesPanel templates={templates} knownExercises={knownExercises} today={today} />
    </div>
  );
}
