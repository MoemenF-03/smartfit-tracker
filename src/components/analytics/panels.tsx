"use client";

import type { ReactNode } from "react";

import { BarChart } from "@/components/charts/bar-chart";
import { LineChart } from "@/components/charts/line-chart";
import { StackedAreaChart, type MacroPoint } from "@/components/charts/stacked-area-chart";
import { formatCompact, formatDayTick, formatNumber } from "@/lib/format";

/** Shared chrome so every analytics card has identical spacing and rhythm. */
export function ChartPanel({
  eyebrow,
  title,
  description,
  empty,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  /** Rendered instead of the chart when there is nothing to plot. */
  empty?: string;
  children: ReactNode;
}) {
  return (
    <section className="sf-card p-5 sm:p-6">
      <p className="sf-eyebrow">{eyebrow}</p>
      <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
        {title}
      </h2>
      {description && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">{description}</p>
      )}

      <div className="mt-5">
        {empty ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-12 text-center text-[13px] leading-relaxed text-fg-muted">
            {empty}
          </p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

export function WeightPanel({
  points,
}: {
  points: { x: string; y: number | null }[];
}) {
  const values = points.map((p) => p.y).filter((v): v is number => v !== null);
  const first = values[0];
  const last = values.at(-1);
  const change = first !== undefined && last !== undefined ? last - first : 0;

  return (
    <ChartPanel
      eyebrow="Body composition"
      title="Body weight trend"
      description={
        values.length >= 2
          ? `${change >= 0 ? "+" : ""}${change.toFixed(1)} kg across the window. Gaps are days you didn't weigh in — not zeros.`
          : "Weigh in on a few mornings and the trend line takes shape."
      }
      empty={
        values.length < 2
          ? "At least two weigh-ins are needed before a trend means anything. Log one from your profile."
          : undefined
      }
    >
      <LineChart
        data={points}
        height={240}
        formatValue={(value) => value.toFixed(1)}
        formatX={formatDayTick}
        seriesLabel="Body weight"
      />
    </ChartPanel>
  );
}

export function CaloriesPanel({
  points,
  target,
}: {
  points: { x: string; y: number }[];
  target: number;
}) {
  const logged = points.filter((point) => point.y > 0);
  const average =
    logged.length > 0
      ? Math.round(logged.reduce((sum, point) => sum + point.y, 0) / logged.length)
      : 0;

  return (
    <ChartPanel
      eyebrow="Nutrition"
      title="Daily calories vs target"
      description={
        logged.length > 0
          ? `Averaging ${formatNumber(average)} kcal on the ${logged.length} days you logged, against a ${formatNumber(target)} kcal target.`
          : "Log some meals and this fills in."
      }
      empty={logged.length === 0 ? "No meals logged in this window yet." : undefined}
    >
      <BarChart
        data={points}
        height={240}
        formatValue={(value) => `${formatNumber(value)} kcal`}
        formatTick={formatCompact}
        formatX={formatDayTick}
        seriesLabel="Calories"
        reference={{ value: target, label: `Target ${formatCompact(target)}` }}
      />
    </ChartPanel>
  );
}

export function MacroPanel({ points }: { points: MacroPoint[] }) {
  const hasData = points.some((point) => point.protein + point.carbs + point.fats > 0);

  return (
    <ChartPanel
      eyebrow="Nutrition"
      title="Macro composition"
      description="Grams per day, stacked. Watch whether protein holds steady while calories move."
      empty={hasData ? undefined : "No macros logged in this window yet."}
    >
      <StackedAreaChart data={points} height={250} formatX={formatDayTick} />
    </ChartPanel>
  );
}

export function VolumePanel({ points }: { points: { x: string; y: number }[] }) {
  const trained = points.filter((point) => point.y > 0);
  const total = trained.reduce((sum, point) => sum + point.y, 0);

  return (
    <ChartPanel
      eyebrow="Training"
      title="Workout volume"
      description={
        trained.length > 0
          ? `${formatNumber(total)} kg moved across ${trained.length} ${trained.length === 1 ? "session" : "sessions"} — Σ reps × weight.`
          : "Volume is Σ reps × weight across every set of a session."
      }
      empty={trained.length === 0 ? "No sessions logged in this window yet." : undefined}
    >
      <BarChart
        data={points}
        height={240}
        formatValue={(value) => `${formatNumber(value)} kg`}
        formatTick={formatCompact}
        formatX={formatDayTick}
        seriesLabel="Volume"
      />
    </ChartPanel>
  );
}
