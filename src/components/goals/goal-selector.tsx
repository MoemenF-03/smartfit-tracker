"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, TrendingDown, TrendingUp } from "lucide-react";

import { changeGoal } from "@/app/(app)/goals/actions";
import { Button } from "@/components/ui/button";
import { OptionCard } from "@/components/ui/option-card";
import { useToast } from "@/components/ui/toast";
import {
  buildPlan,
  GOALS,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/fitness";
import { formatNumber, formatSigned } from "@/lib/format";

const ICONS = {
  bulking: TrendingUp,
  shredding: TrendingDown,
  maintenance: Sparkles,
} as const;

/**
 * Goal switcher.
 *
 * Each option previews the target it would produce for *this* athlete, so the
 * choice is made against real numbers rather than three abstract words.
 */
export function GoalSelector({
  current,
  stats,
}: {
  current: Goal;
  stats: {
    age: number;
    gender: Gender;
    heightCm: number;
    weightKg: number;
    activityLevel: ActivityLevel;
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Goal>(current);

  const dirty = selected !== current;

  function save() {
    startTransition(async () => {
      const result = await changeGoal(selected);
      if (!result.ok) {
        toast.error("Couldn't change your goal", result.error);
        return;
      }
      const label = GOALS.find((goal) => goal.value === selected)?.label ?? selected;
      toast.success("Goal updated", `Targets recalculated for ${label.toLowerCase()}.`);
      router.refresh();
    });
  }

  return (
    <section className="sf-card p-5 sm:p-6">
      <p className="sf-eyebrow">Change goal</p>
      <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
        Pick the phase you&apos;re in
      </h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
        Each option shows the daily target it would give you at your current weight.
      </p>

      <div className="mt-5 space-y-2" role="radiogroup" aria-label="Goal">
        {GOALS.map((goal) => {
          const preview = buildPlan(
            {
              weightKg: stats.weightKg,
              heightCm: stats.heightCm,
              age: stats.age,
              gender: stats.gender,
              activityLevel: stats.activityLevel,
            },
            goal.value,
          );
          const Icon = ICONS[goal.value];

          return (
            <OptionCard
              key={goal.value}
              selected={selected === goal.value}
              onSelect={() => setSelected(goal.value)}
              title={`${goal.label} — ${goal.tagline}`}
              description={goal.description}
              meta={`${formatNumber(preview.targetCalories)} kcal`}
              icon={<Icon className="size-4" aria-hidden="true" />}
            />
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-[12.5px] leading-relaxed text-fg-faint">
          {dirty
            ? `Switching to ${GOALS.find((g) => g.value === selected)?.label.toLowerCase()} changes your daily calories by ${formatSigned(
                buildPlan(stats, selected).targetCalories - buildPlan(stats, current).targetCalories,
              )} kcal.`
            : "This is your current goal."}
        </p>
        <Button onClick={save} disabled={!dirty} loading={pending} className="shrink-0">
          Save goal
        </Button>
      </div>
    </section>
  );
}
