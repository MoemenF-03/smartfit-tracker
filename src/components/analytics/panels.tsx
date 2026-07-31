"use client";

import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";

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
  const ta = useTranslations("analytics");
  const locale = useLocale();
  const t = useTranslations("analytics");
  const values = points.map((p) => p.y).filter((v): v is number => v !== null);
  const first = values[0];
  const last = values.at(-1);
  const change = first !== undefined && last !== undefined ? last - first : 0;

  return (
    <ChartPanel
      eyebrow={t("bodyComposition")}
      title={t("weightTrend")}
      description={
        values.length >= 2
          ? t("weightTrendDesc", { change: `${change >= 0 ? "+" : ""}${change.toFixed(1)}` })
          : t("weightTrendEmpty")
      }
      empty={
        values.length < 2
          ? t("weightTrendNeedsTwo")
          : undefined
      }
    >
      <LineChart
        data={points}
        height={240}
        formatValue={(value) => value.toFixed(1)}
        formatX={(iso) => formatDayTick(iso, locale)}
        seriesLabel={ta("seriesBodyWeight")}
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
  const ta = useTranslations("analytics");
  const locale = useLocale();
  const t = useTranslations("analytics");
  const tn = useTranslations("nutrition");
  const logged = points.filter((point) => point.y > 0);
  const average =
    logged.length > 0
      ? Math.round(logged.reduce((sum, point) => sum + point.y, 0) / logged.length)
      : 0;

  return (
    <ChartPanel
      eyebrow={tn("eyebrow")}
      title={t("caloriesTitle")}
      description={
        logged.length > 0
          ? t("caloriesDesc", { avg: formatNumber(average), days: logged.length, target: formatNumber(target) })
          : t("caloriesEmptyDesc")
      }
      empty={logged.length === 0 ? t("caloriesEmpty") : undefined}
    >
      <BarChart
        data={points}
        height={240}
        formatValue={(value) => `${formatNumber(value)} kcal`}
        formatTick={formatCompact}
        formatX={(iso) => formatDayTick(iso, locale)}
        seriesLabel={ta("seriesCalories")}
        reference={{ value: target, label: ta("targetRef", { value: formatCompact(target) }) }}
      />
    </ChartPanel>
  );
}

export function MacroPanel({ points }: { points: MacroPoint[] }) {
  const t = useTranslations("analytics");
  const locale = useLocale();
  const tn = useTranslations("nutrition");
  const hasData = points.some((point) => point.protein + point.carbs + point.fats > 0);

  return (
    <ChartPanel
      eyebrow={tn("eyebrow")}
      title={t("macroTitle")}
      description={t("macroDesc")}
      empty={hasData ? undefined : t("macroEmpty")}
    >
      <StackedAreaChart data={points} height={250} formatX={(iso) => formatDayTick(iso, locale)} />
    </ChartPanel>
  );
}

export function VolumePanel({ points }: { points: { x: string; y: number }[] }) {
  const ta = useTranslations("analytics");
  const locale = useLocale();
  const t = useTranslations("analytics");
  const tw = useTranslations("workouts");
  const trained = points.filter((point) => point.y > 0);
  const total = trained.reduce((sum, point) => sum + point.y, 0);

  return (
    <ChartPanel
      eyebrow={tw("eyebrow")}
      title={t("volumeTitle")}
      description={
        trained.length > 0
          ? t("volumeDesc", { total: formatNumber(total), count: trained.length })
          : t("volumeDescEmpty")
      }
      empty={trained.length === 0 ? t("volumeEmpty") : undefined}
    >
      <BarChart
        data={points}
        height={240}
        formatValue={(value) => `${formatNumber(value)} kg`}
        formatTick={formatCompact}
        formatX={(iso) => formatDayTick(iso, locale)}
        seriesLabel={ta("seriesVolume")}
      />
    </ChartPanel>
  );
}
