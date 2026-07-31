"use client";

import { BarChart } from "@/components/charts/bar-chart";
import { useLocale, useTranslations } from "next-intl";
import { formatCompact, formatDayTick, formatNumber } from "@/lib/format";

/**
 * Seven-day calorie adherence.
 *
 * One bar per day, one reference line for the target — a week that averages
 * out is what actually moves body weight, not any single day.
 */
export function WeeklyNutrition({
  days,
  targetCalories,
}: {
  days: { date: string; calories: number }[];
  targetCalories: number;
}) {
  const ta = useTranslations("analytics");
  const locale = useLocale();
  const tn = useTranslations("nutrition");
  const t = useTranslations("nutrition");
  const logged = days.filter((day) => day.calories > 0);
  const average =
    logged.length > 0
      ? Math.round(logged.reduce((sum, day) => sum + day.calories, 0) / logged.length)
      : 0;
  const drift = average - targetCalories;

  return (
    <section className="sf-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">{t("lastSevenDays")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("calorieAdherence")}
          </h2>
        </div>
        <div className="text-right">
          <p className="sf-eyebrow">{t("dailyAverage")}</p>
          <p className="sf-metric mt-1.5 text-[20px] text-fg">
            {logged.length > 0 ? formatNumber(average) : "—"}
            <span className="ml-1 font-sans text-[11px] font-medium text-fg-faint">kcal</span>
          </p>
        </div>
      </div>

      <div className="mt-5">
        <BarChart
          data={days.map((day) => ({ x: day.date, y: day.calories }))}
          height={196}
          formatValue={(value) => `${formatNumber(value)} kcal`}
          formatTick={formatCompact}
          formatX={(iso) => formatDayTick(iso, locale)}
          seriesLabel={ta("seriesCalories")}
          reference={{ value: targetCalories, label: ta("targetRef", { value: formatCompact(targetCalories) }) }}
        />
      </div>

      <p className="mt-4 border-t border-line pt-4 text-[12.5px] leading-relaxed text-fg-muted">
        {logged.length === 0
          ? tn("noneLoggedWeek")
          : tn("weekAverage", {
              amount: formatNumber(Math.abs(drift)),
              direction: tn(drift >= 0 ? "above" : "below"),
              count: logged.length,
            })}
      </p>
    </section>
  );
}
