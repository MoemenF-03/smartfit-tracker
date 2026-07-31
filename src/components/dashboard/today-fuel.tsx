"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Plus } from "lucide-react";

import { CHART_COLORS } from "@/components/charts/chart-core";
import { Meter } from "@/components/charts/meters";
import { ProgressRing } from "@/components/charts/progress-ring";
import { formatNumber } from "@/lib/format";
import type { DayTotals } from "@/lib/types";

/**
 * The dashboard's hero: one ring for calories, three meters for macros.
 *
 * The ring's inner arc tracks protein — the macro that decides whether a bulk
 * builds muscle or just adds weight — so the two numbers that matter most are
 * legible from across the room.
 */
export function TodayFuel({
  totals,
  targetCalories,
  proteinTarget,
  carbsTarget,
  fatsTarget,
}: {
  totals: DayTotals;
  targetCalories: number;
  proteinTarget: number;
  carbsTarget: number;
  fatsTarget: number;
}) {
  const t = useTranslations("dashboard");
  const tm = useTranslations("macros");
  const locale = useLocale();
  const remaining = Math.round(targetCalories - totals.calories);
  const percent = targetCalories > 0 ? Math.round((totals.calories / targetCalories) * 100) : 0;

  return (
    <section className="sf-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">{t("todaysFuel")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("caloriesAndMacros")}
          </h2>
        </div>
        <Link
          href="/nutrition"
          className="flex h-9 items-center gap-1.5 rounded-lg border border-line bg-ink-850 px-3 text-[12.5px] font-medium text-fg transition-colors hover:border-line-strong hover:bg-ink-800"
        >
          <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
          {t("logMeal")}
        </Link>
      </div>

      <div className="mt-6 flex flex-col items-center gap-8 sm:flex-row sm:items-center sm:gap-9">
        <div className="shrink-0">
          <ProgressRing
            value={totals.calories}
            target={targetCalories}
            size={196}
            thickness={13}
            inner={{
              value: totals.proteinG,
              target: proteinTarget,
              color: CHART_COLORS.protein,
              label: tm("protein"),
            }}
          >
            <div>
              <p className="sf-metric text-[36px] leading-none text-fg">
                {formatNumber(totals.calories, locale)}
              </p>
              <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-fg-faint">
                {t("ofTarget", { target: formatNumber(targetCalories, locale) })}
              </p>
              <p className="mt-3 text-[12.5px] font-medium text-fg-muted">
                {remaining >= 0 ? (
                  <>
                    <span className="text-volt">{formatNumber(remaining, locale)}</span> {t("left")}
                  </>
                ) : (
                  <>
                    <span className="text-warn">{formatNumber(Math.abs(remaining), locale)}</span> {t("over")}
                  </>
                )}
              </p>
            </div>
          </ProgressRing>
        </div>

        <div className="w-full flex-1 space-y-5">
          <Meter
            label={tm("protein")}
            value={totals.proteinG}
            target={proteinTarget}
            color={CHART_COLORS.protein}
          />
          <Meter
            label={tm("carbs")}
            value={totals.carbsG}
            target={carbsTarget}
            color={CHART_COLORS.carbs}
            delay={0.08}
          />
          <Meter
            label={tm("fats")}
            value={totals.fatsG}
            target={fatsTarget}
            color={CHART_COLORS.fats}
            delay={0.16}
          />
        </div>
      </div>

      <p className="mt-6 border-t border-line pt-4 text-[12.5px] text-fg-faint">
        {totals.calories === 0
          ? t("nothingLoggedYet")
          : t("percentConsumed", { percent })}
      </p>
    </section>
  );
}
