import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { TemplateList } from "@/components/nutrition/template-list";
import { PageHeader } from "@/components/ui/card";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { getMealTemplates, getMealsForDate } from "@/lib/queries";

export const metadata: Metadata = { title: "Templates" };

export default async function MealTemplatesPage() {
  await requireOnboardedProfile();
  const today = await getToday();

  // Today's meals ride along because every card's primary action is "Use for
  // today": without them the apply dialog could not warn that the day already
  // has food in it, and would quietly offer append against an unknown day.
  const [templates, todaysMeals] = await Promise.all([
    getMealTemplates(),
    getMealsForDate(today),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/nutrition"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Nutrition
      </Link>

      <PageHeader
        eyebrow="Nutrition"
        title="Templates"
        description="Meals and whole days worth repeating. Use one and it lands on today's log in a tap."
      />

      <TemplateList templates={templates} today={today} todaysMeals={todaysMeals} />
    </div>
  );
}
