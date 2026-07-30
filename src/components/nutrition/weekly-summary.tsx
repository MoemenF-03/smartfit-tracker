"use client";

import { BarChart } from "@/components/charts/bar-chart";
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
          <p className="sf-eyebrow">Last 7 days</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            Calorie adherence
          </h2>
        </div>
        <div className="text-right">
          <p className="sf-eyebrow">Daily average</p>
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
          formatX={formatDayTick}
          seriesLabel="Calories"
          reference={{ value: targetCalories, label: `Target ${formatCompact(targetCalories)}` }}
        />
      </div>

      <p className="mt-4 border-t border-line pt-4 text-[12.5px] leading-relaxed text-fg-muted">
        {logged.length === 0
          ? "No meals logged in the last seven days. The chart fills in from your first entry."
          : `Averaging ${formatNumber(Math.abs(drift))} kcal ${drift >= 0 ? "above" : "below"} target across ${logged.length} logged ${logged.length === 1 ? "day" : "days"}.`}
      </p>
    </section>
  );
}
