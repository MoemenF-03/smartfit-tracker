import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Dumbbell, Plus, UtensilsCrossed } from "lucide-react";

import { GoalStatus } from "@/components/dashboard/goal-status";
import { TodayFuel } from "@/components/dashboard/today-fuel";
import { WeekTraining } from "@/components/dashboard/week-training";
import { WeightTrend } from "@/components/dashboard/weight-trend";
import { ButtonLink } from "@/components/ui/button";
import { SessionRow } from "@/components/workouts/session-row";
import { requireOnboardedProfile } from "@/lib/auth";
import { getLocalHour, getToday, weekRange } from "@/lib/dates";
import { buildPlan } from "@/lib/fitness";
import { firstName, formatDateLong, greetingFor } from "@/lib/format";
import { totalsFor } from "@/lib/aggregate";
import { getMealsForDate, getSessions, getSessionsBetween, getWeightLogs } from "@/lib/queries";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { profile } = await requireOnboardedProfile();
  const today = await getToday();
  const hour = await getLocalHour();
  const week = weekRange(today);

  const plan = buildPlan(
    {
      weightKg: Number(profile.weight_kg),
      heightCm: Number(profile.height_cm),
      age: profile.age,
      gender: profile.gender,
      activityLevel: profile.activity_level,
    },
    profile.goal,
  );

  // Independent reads — fire them together rather than in a waterfall.
  const [meals, weekSessions, weightLogs, recentSessions] = await Promise.all([
    getMealsForDate(today),
    getSessionsBetween(week.start, week.end),
    getWeightLogs(60),
    getSessions(3),
  ]);

  const totals = totalsFor(meals);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="sf-eyebrow flex items-center gap-2">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            {formatDateLong(today)}
          </p>
          <h1 className="font-display text-[28px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[34px]">
            {greetingFor(hour)}, {firstName(profile.full_name)}.
          </h1>
        </div>

        <div className="flex gap-2">
          <ButtonLink
            href="/workouts/new"
            icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
          >
            Start workout
          </ButtonLink>
          <ButtonLink
            href="/nutrition"
            variant="secondary"
            icon={<UtensilsCrossed className="size-4" aria-hidden="true" strokeWidth={1.85} />}
          >
            Log meal
          </ButtonLink>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <TodayFuel
            totals={totals}
            targetCalories={plan.targetCalories}
            proteinTarget={plan.proteinG}
            carbsTarget={plan.carbsG}
            fatsTarget={plan.fatsG}
          />
        </div>
        <div className="lg:col-span-5">
          <GoalStatus plan={plan} consumedCalories={totals.calories} />
        </div>

        <div className="lg:col-span-5">
          <WeekTraining sessions={weekSessions} days={week.days} />
        </div>
        <div className="lg:col-span-7">
          <WeightTrend logs={weightLogs} goal={profile.goal} />
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[17px] font-semibold tracking-tight text-fg">
            Recent sessions
          </h2>
          {recentSessions.length > 0 && (
            <Link
              href="/workouts"
              className="text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
            >
              View all
            </Link>
          )}
        </div>

        {recentSessions.length === 0 ? (
          <div className="sf-card flex flex-col items-center px-6 py-10 text-center">
            <Dumbbell className="size-5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
            <p className="mt-3 text-[13.5px] font-medium text-fg">Your log starts empty</p>
            <p className="mt-1 max-w-sm text-[12.5px] leading-relaxed text-fg-muted">
              Record one session and the dashboard fills with volume, weekly load and per-lift
              strength curves.
            </p>
            <ButtonLink href="/workouts/new" size="sm" className="mt-5">
              Start your first workout
            </ButtonLink>
          </div>
        ) : (
          <div className="space-y-2">
            {recentSessions.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
