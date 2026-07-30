"use client";

import { useState } from "react";
import { TrendingUp } from "lucide-react";

import { LineChart } from "@/components/charts/line-chart";
import { Stat } from "@/components/ui/stat";
import { formatDateShort, formatDayTick, formatNumber } from "@/lib/format";

export interface ExerciseSeries {
  name: string;
  sessions: number;
  /** One point per session, oldest first. */
  points: { date: string; estimatedMax: number; topWeight: number; volume: number }[];
}

/**
 * Strength over time, one exercise at a time.
 *
 * The line plots estimated 1RM (Epley) rather than raw top weight, so a heavy
 * triple and a lighter set of ten are comparable — otherwise switching rep
 * ranges looks like losing strength.
 */
export function ExerciseProgress({ series }: { series: ExerciseSeries[] }) {
  const [selected, setSelected] = useState(series[0]?.name ?? "");
  const active = series.find((item) => item.name === selected) ?? series[0];

  if (!active) return null;

  const best = active.points.reduce(
    (top, point) => (point.estimatedMax > top.estimatedMax ? point : top),
    active.points[0]!,
  );
  const heaviest = active.points.reduce(
    (top, point) => (point.topWeight > top.topWeight ? point : top),
    active.points[0]!,
  );
  const first = active.points[0]!;
  const latest = active.points.at(-1)!;
  const change = latest.estimatedMax - first.estimatedMax;

  return (
    <div className="space-y-4">
      {/* Exercise picker — a horizontal rail so it works on a phone too. */}
      <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        {series.map((item) => (
          <button
            key={item.name}
            type="button"
            onClick={() => setSelected(item.name)}
            aria-pressed={item.name === active.name}
            className={
              item.name === active.name
                ? "shrink-0 rounded-lg border border-volt/50 bg-volt/[0.08] px-3 py-2 text-[12.5px] font-medium text-fg"
                : "shrink-0 rounded-lg border border-line bg-ink-900 px-3 py-2 text-[12.5px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
            }
          >
            {item.name}
            <span className="ml-1.5 font-mono text-[10.5px] text-fg-faint">{item.sessions}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Best e1RM"
          value={formatNumber(best.estimatedMax)}
          unit="kg"
          footer={formatDateShort(best.date)}
          icon={TrendingUp}
        />
        <Stat
          label="Heaviest set"
          value={formatNumber(heaviest.topWeight)}
          unit="kg"
          footer={formatDateShort(heaviest.date)}
        />
        <Stat
          label="Sessions"
          value={String(active.sessions)}
          footer={`Since ${formatDateShort(first.date)}`}
        />
        <Stat
          label="Change"
          value={`${change >= 0 ? "+" : ""}${Math.round(change * 10) / 10}`}
          unit="kg"
          delta={{
            value: change >= 0 ? "Trending up" : "Trending down",
            tone: change > 0 ? "up" : change < 0 ? "down" : "flat",
          }}
        />
      </div>

      <section className="sf-card p-5 sm:p-6">
        <p className="sf-eyebrow">Estimated 1 rep max</p>
        <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
          {active.name}
        </h2>

        <div className="mt-5">
          {active.points.length < 2 ? (
            <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-[13px] text-fg-muted">
              One session logged so far. Train {active.name.toLowerCase()} again and the curve
              appears here.
            </p>
          ) : (
            <LineChart
              data={active.points.map((point) => ({ x: point.date, y: point.estimatedMax }))}
              height={230}
              formatValue={(value) => `${Math.round(value)}`}
              formatX={formatDayTick}
              seriesLabel="Estimated 1RM"
              reference={{ value: first.estimatedMax, label: "First session" }}
            />
          )}
        </div>

        <p className="mt-4 border-t border-line pt-4 text-[12.5px] leading-relaxed text-fg-faint">
          Epley formula: weight × (1 + reps ÷ 30). The best set of each session is plotted.
        </p>
      </section>
    </div>
  );
}
