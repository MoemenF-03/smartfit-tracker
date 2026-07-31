"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import {
  AxisText,
  CHART_COLORS,
  ChartCanvas,
  ChartLegend,
  ChartTooltip,
  MACRO_META,
  niceTicks,
  smoothPath,
  tickIndices,
} from "@/components/charts/chart-core";

export interface MacroPoint {
  x: string;
  protein: number;
  carbs: number;
  fats: number;
}

const PAD = { top: 14, right: 14, bottom: 22, left: 42 };

/**
 * Macro composition over time, stacked bottom-up: protein → carbs → fats.
 *
 * Bands are separated by a 2px stroke in the surface colour rather than by an
 * outline, so neighbouring hues read apart without any extra ink. The three
 * hues are a CVD-validated set and the legend is always present.
 */
export function StackedAreaChart({
  data,
  height = 240,
  formatX,
}: {
  data: MacroPoint[];
  height?: number;
  formatX: (iso: string) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const t = useTranslations("analytics");
  const tm = useTranslations("macros");

  const ticks = useMemo(() => {
    const max = Math.max(...data.map((d) => d.protein + d.carbs + d.fats), 1);
    return niceTicks(max * 1.08, 4);
  }, [data]);

  if (data.length === 0) return null;
  const top = ticks.at(-1) ?? 1;

  return (
    <div className="space-y-3">
      <ChartCanvas
        height={height}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const plotWidth = rect.width - PAD.left - PAD.right;
          const ratio = (event.clientX - rect.left - PAD.left) / Math.max(plotWidth, 1);
          const index = Math.round(ratio * (data.length - 1));
          setHover(index >= 0 && index < data.length ? index : null);
        }}
        onPointerLeave={() => setHover(null)}
      >
        {(width) => {
          const plotW = Math.max(width - PAD.left - PAD.right, 1);
          const plotH = height - PAD.top - PAD.bottom;
          const xAt = (i: number) =>
            PAD.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
          const yAt = (v: number) => PAD.top + plotH - (v / top) * plotH;

          // Running cumulative totals give each band its lower boundary.
          const boundaries: number[][] = data.map((point) => {
            const p = point.protein;
            const pc = p + point.carbs;
            const pcf = pc + point.fats;
            return [0, p, pc, pcf];
          });

          return (
            <>
              <svg
                width={width}
                height={height}
                role="img"
                aria-label={t("macroChartAria")}
                className="overflow-visible"
              >
                {ticks.map((tick) => (
                  <g key={tick}>
                    <line
                      x1={PAD.left}
                      x2={width - PAD.right}
                      y1={yAt(tick)}
                      y2={yAt(tick)}
                      stroke={CHART_COLORS.grid}
                      strokeWidth={1}
                    />
                    <AxisText x={PAD.left - 8} y={yAt(tick) + 3.5} anchor="end">
                      {`${tick}g`}
                    </AxisText>
                  </g>
                ))}

                {MACRO_META.map((series, band) => {
                  const upper = data.map((_, i) => ({
                    x: xAt(i),
                    y: yAt(boundaries[i]![band + 1]!),
                  }));
                  const lower = data.map((_, i) => ({
                    x: xAt(i),
                    y: yAt(boundaries[i]![band]!),
                  }));
                  const areaPath = `${smoothPath(upper)} L ${lower.at(-1)!.x} ${lower.at(-1)!.y} ${smoothPath(
                    [...lower].reverse(),
                  ).replace(/^M/, "L")} Z`;

                  return (
                    <g key={series.key}>
                      <path d={areaPath} fill={series.color} fillOpacity={0.82} />
                      {/* 2px surface gap between touching bands */}
                      {band > 0 && (
                        <path
                          d={smoothPath(lower)}
                          fill="none"
                          stroke={CHART_COLORS.surface}
                          strokeWidth={2}
                        />
                      )}
                    </g>
                  );
                })}

                {hover !== null && (
                  <line
                    x1={xAt(hover)}
                    x2={xAt(hover)}
                    y1={PAD.top}
                    y2={PAD.top + plotH}
                    stroke={CHART_COLORS.surface}
                    strokeWidth={2}
                  />
                )}

                {tickIndices(data.length, Math.min(5, data.length)).map((index) => (
                  <AxisText key={index} x={xAt(index)} y={height - 4}>
                    {formatX(data[index]!.x)}
                  </AxisText>
                ))}
              </svg>

              {hover !== null && data[hover] && (
                <ChartTooltip
                  x={xAt(hover)}
                  containerWidth={width}
                  title={formatX(data[hover]!.x)}
                  rows={MACRO_META.map((series) => ({
                    label: tm(series.labelKey),
                    value: `${Math.round(data[hover]![series.key])}g`,
                    color: series.color,
                  }))}
                />
              )}
            </>
          );
        }}
      </ChartCanvas>

      <ChartLegend items={MACRO_META.map((m) => ({ label: tm(m.labelKey), color: m.color }))} />
    </div>
  );
}
