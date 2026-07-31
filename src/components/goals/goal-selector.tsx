"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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
  const tt = useTranslations("toasts");
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [selected, setSelected] = useState<Goal>(current);
  const tg = useTranslations("goals");
  const t = useTranslations("goalsPage");

  const dirty = selected !== current;

  function save() {
    startTransition(async () => {
      const result = await changeGoal(selected);
      if (!result.ok) {
        toast.error(tt("goalFailed"), tt(result.error));
        return;
      }
      toast.success(t("goalUpdated"), t("goalUpdatedBody", { goal: tg(selected) }));
      router.refresh();
    });
  }

  return (
    <section className="sf-card p-5 sm:p-6">
      <p className="sf-eyebrow">{t("changeGoal")}</p>
      <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
        {t("pickPhase")}
      </h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
        {t("pickPhaseSub")}
      </p>

      <div className="mt-5 space-y-2" role="radiogroup" aria-label={t("changeGoal")}>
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
              title={`${tg(goal.value)} — ${tg(`${goal.value}Tagline`)}`}
              description={tg(`${goal.value}Body`)}
              meta={`${formatNumber(preview.targetCalories)} kcal`}
              icon={<Icon className="size-4" aria-hidden="true" />}
            />
          );
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-[12.5px] leading-relaxed text-fg-faint">
          {dirty
            ? t("switchingTo", {
                goal: tg(selected),
                delta: formatSigned(
                  buildPlan(stats, selected).targetCalories -
                    buildPlan(stats, current).targetCalories,
                ),
              })
            : t("currentGoalIs")}
        </p>
        <Button onClick={save} disabled={!dirty} loading={pending} className="shrink-0">
          {t("saveGoal")}
        </Button>
      </div>
    </section>
  );
}
