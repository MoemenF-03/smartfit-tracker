"use client";

import { CHART_COLORS } from "@/components/charts/chart-core";
import { useTranslations } from "next-intl";
import { Meter } from "@/components/charts/meters";
import { ProgressRing } from "@/components/charts/progress-ring";
import type { FitnessPlan } from "@/lib/fitness";
import { formatNumber } from "@/lib/format";
import type { DayTotals } from "@/lib/types";

/** Compact version of the calorie ring for the nutrition day view. */
export function DaySummary({
  totals,
  plan,
  mealCount,
}: {
  totals: DayTotals;
  plan: FitnessPlan;
  mealCount: number;
}) {
  const t = useTranslations("nutrition");
  const tm = useTranslations("macros");
  const remaining = Math.round(plan.targetCalories - totals.calories);

  return (
    <section className="sf-card p-5 sm:p-6">
      <div className="flex flex-col items-center gap-7 sm:flex-row sm:gap-8">
        <ProgressRing
          value={totals.calories}
          target={plan.targetCalories}
          size={158}
          thickness={11}
        >
          <div>
            <p className="sf-metric text-[28px] leading-none text-fg">
              {formatNumber(totals.calories)}
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-fg-faint">
              {t("ofTotal", { total: formatNumber(plan.targetCalories) })}
            </p>
          </div>
        </ProgressRing>

        <div className="w-full flex-1 space-y-4">
          <Meter
            label={tm("protein")}
            value={totals.proteinG}
            target={plan.proteinG}
            color={CHART_COLORS.protein}
          />
          <Meter
            label={tm("carbs")}
            value={totals.carbsG}
            target={plan.carbsG}
            color={CHART_COLORS.carbs}
            delay={0.08}
          />
          <Meter
            label={tm("fats")}
            value={totals.fatsG}
            target={plan.fatsG}
            color={CHART_COLORS.fats}
            delay={0.16}
          />
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <div className="bg-ink-900 px-3 py-3.5">
          <dt className="sf-eyebrow">{t("consumed")}</dt>
          <dd className="sf-metric mt-1.5 text-[17px] text-fg">{formatNumber(totals.calories)}</dd>
        </div>
        <div className="bg-ink-900 px-3 py-3.5">
          <dt className="sf-eyebrow">{remaining >= 0 ? t("remaining") : t("over")}</dt>
          <dd
            className="sf-metric mt-1.5 text-[17px]"
            style={{ color: remaining >= 0 ? CHART_COLORS.volt : "#fab219" }}
          >
            {formatNumber(Math.abs(remaining))}
          </dd>
        </div>
        <div className="bg-ink-900 px-3 py-3.5">
          <dt className="sf-eyebrow">{t("mealsCount")}</dt>
          <dd className="sf-metric mt-1.5 text-[17px] text-fg">{mealCount}</dd>
        </div>
      </dl>
    </section>
  );
}
