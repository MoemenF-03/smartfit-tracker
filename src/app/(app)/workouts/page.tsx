import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChartLine, ClipboardList, Plus } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { WorkoutHistory } from "@/components/workouts/workout-history";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getSessions } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("workouts");
  return { title: t("title") };
}

export default async function WorkoutsPage() {
  await requireOnboardedProfile();
  const t = await getTranslations("workouts");
  const [sessions, today] = await Promise.all([getSessions(200), getToday()]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        action={
          <>
            <ButtonLink
              href="/workouts/templates"
              variant="secondary"
              icon={<ClipboardList className="size-4" aria-hidden="true" strokeWidth={1.85} />}
            >
              {t("templates")}
            </ButtonLink>
            <ButtonLink
              href="/workouts/progress"
              variant="secondary"
              icon={<ChartLine className="size-4" aria-hidden="true" strokeWidth={1.85} />}
            >
              {t("progress")}
            </ButtonLink>
            <ButtonLink
              href="/workouts/new"
              icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              {t("newSession")}
            </ButtonLink>
          </>
        }
      />

      <WorkoutHistory sessions={sessions} today={today} />
    </div>
  );
}
