"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";

import {
  AxisText,
  CHART_COLORS,
  ChartCanvas,
  ChartTooltip,
  niceTicks,
  tickIndices,
} from "@/components/charts/chart-core";

export interface BarPoint {
  x: string;
  y: number;
}

interface BarChartProps {
  data: BarPoint[];
  height?: number;
  color?: string;
  formatValue: (value: number) => string;
  formatTick?: (value: number) => string;
  formatX: (iso: string) => string;
  seriesLabel: string;
  /** Horizontal reference line — the daily target, drawn once and labelled. */
  reference?: { value: number; label: string };
}

const PAD = { top: 16, right: 14, bottom: 22, left: 42 };
const MAX_BAR = 24;
const MIN_GAP = 2;

/** Rounded top, square baseline — the mark grows out of the axis. */
function barPath(x: number, y: number, w: number, h: number, r = 4): string {
  const radius = Math.max(0, Math.min(r, h, w / 2));
  const bottom = y + h;
  return [
    `M ${x} ${bottom}`,
    `L ${x} ${y + radius}`,
    `Q ${x} ${y} ${x + radius} ${y}`,
    `L ${x + w - radius} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + radius}`,
    `L ${x + w} ${bottom}`,
    "Z",
  ].join(" ");
}

/**
 * Single-series column chart. One colour for every bar — the reference line
 * carries "above / below target", so colour never has to encode rank.
 */
export function BarChart({
  data,
  height = 220,
  color = CHART_COLORS.volt,
  formatValue,
  formatTick,
  formatX,
  seriesLabel,
  reference,
}: BarChartProps) {
  const ta = useTranslations("analytics");
  const [hover, setHover] = useState<number | null>(null);

  const ticks = useMemo(() => {
    const max = Math.max(...data.map((d) => d.y), reference?.value ?? 0, 1);
    return niceTicks(max * 1.08, 4);
  }, [data, reference]);

  if (data.length === 0) return null;
  const top = ticks.at(-1) ?? 1;

  return (
    <ChartCanvas
      height={height}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const plotWidth = rect.width - PAD.left - PAD.right;
        const ratio = (event.clientX - rect.left - PAD.left) / Math.max(plotWidth, 1);
        const index = Math.floor(ratio * data.length);
        setHover(index >= 0 && index < data.length ? index : null);
      }}
      onPointerLeave={() => setHover(null)}
    >
      {(width) => {
        const plotW = Math.max(width - PAD.left - PAD.right, 1);
        const plotH = height - PAD.top - PAD.bottom;
        const band = plotW / data.length;
        const barW = Math.max(2, Math.min(MAX_BAR, band - MIN_GAP * 2));
        const yAt = (v: number) => PAD.top + plotH - (v / top) * plotH;

        return (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={ta("byDayAria", { series: seriesLabel })}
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
                    {(formatTick ?? formatValue)(tick)}
                  </AxisText>
                </g>
              ))}

              {data.map((point, index) => {
                const x = PAD.left + index * band + (band - barW) / 2;
                const h = Math.max(point.y > 0 ? 2 : 0, (point.y / top) * plotH);
                const y = PAD.top + plotH - h;
                const active = hover === index;
                return (
                  <path
                    key={point.x}
                    d={barPath(x, y, barW, h)}
                    fill={color}
                    opacity={hover === null || active ? 0.92 : 0.4}
                    style={{ transition: "opacity 140ms ease" }}
                  />
                );
              })}

              {reference && (
                <g>
                  <line
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={yAt(reference.value)}
                    y2={yAt(reference.value)}
                    stroke={CHART_COLORS.muted}
                    strokeWidth={1}
                  />
                  <AxisText x={width - PAD.right} y={yAt(reference.value) - 6} anchor="end">
                    {reference.label}
                  </AxisText>
                </g>
              )}

              {tickIndices(data.length, Math.min(6, data.length)).map((index) => (
                <AxisText key={index} x={PAD.left + index * band + band / 2} y={height - 4}>
                  {formatX(data[index]!.x)}
                </AxisText>
              ))}
            </svg>

            {hover !== null && data[hover] && (
              <ChartTooltip
                x={PAD.left + hover * band + band / 2}
                containerWidth={width}
                title={formatX(data[hover]!.x)}
                rows={[{ label: seriesLabel, value: formatValue(data[hover]!.y), color }]}
              />
            )}
          </>
        );
      }}
    </ChartCanvas>
  );
}
