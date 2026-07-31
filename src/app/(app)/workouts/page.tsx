import type { Metadata } from "next";
import { ChartLine, ClipboardList, Plus } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/card";
import { WorkoutHistory } from "@/components/workouts/workout-history";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getSessions } from "@/lib/queries";

export const metadata: Metadata = { title: "Workouts" };

export default async function WorkoutsPage() {
  await requireOnboardedProfile();
  const [sessions, today] = await Promise.all([getSessions(200), getToday()]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Training"
        title="Workouts"
        description="Every session you've logged, searchable by name or by the movements inside it."
        action={
          <>
            <ButtonLink
              href="/workouts/templates"
              variant="secondary"
              icon={<ClipboardList className="size-4" aria-hidden="true" strokeWidth={1.85} />}
            >
              Templates
            </ButtonLink>
            <ButtonLink
              href="/workouts/progress"
              variant="secondary"
              icon={<ChartLine className="size-4" aria-hidden="true" strokeWidth={1.85} />}
            >
              Progress
            </ButtonLink>
            <ButtonLink
              href="/workouts/new"
              icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              New session
            </ButtonLink>
          </>
        }
      />

      <WorkoutHistory sessions={sessions} today={today} />
    </div>
  );
}
