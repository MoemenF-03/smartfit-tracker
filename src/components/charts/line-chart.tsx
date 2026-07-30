"use client";

import { useMemo, useState } from "react";

import {
  AxisText,
  CHART_COLORS,
  ChartCanvas,
  ChartTooltip,
  niceBounds,
  smoothPath,
  tickIndices,
} from "@/components/charts/chart-core";

export interface LinePoint {
  /** ISO date — the tooltip title and x tick both come from this. */
  x: string;
  /** `null` breaks the line: a gap in the data is not a value of zero. */
  y: number | null;
}

interface LineChartProps {
  data: LinePoint[];
  height?: number;
  color?: string;
  /** Formats the y value in the tooltip and the end label. */
  formatValue: (value: number) => string;
  /** Formats the x tick labels. */
  formatX: (iso: string) => string;
  /** Series name — used by the tooltip row (a single series needs no legend). */
  seriesLabel: string;
  /** Optional horizontal marker, e.g. a starting weight. */
  reference?: { value: number; label: string };
}

const PAD = { top: 14, right: 14, bottom: 22, left: 42 };

/**
 * Single-series trend line. 2px stroke, 10%-opacity wash beneath it, hairline
 * grid, an 8px end marker with a 2px surface ring, and a crosshair tooltip.
 */
export function LineChart({
  data,
  height = 220,
  color = CHART_COLORS.volt,
  formatValue,
  formatX,
  seriesLabel,
  reference,
}: LineChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  // SVG url(#…) references cannot contain spaces.
  const gradientId = seriesLabel.replace(/[^a-zA-Z0-9]/g, "");

  const values = useMemo(
    () => data.map((d) => d.y).filter((v): v is number => v !== null),
    [data],
  );

  const bounds = useMemo(() => {
    if (values.length === 0) return { ticks: [0, 1], lo: 0, hi: 1 };
    const min = Math.min(...values, reference?.value ?? Infinity);
    const max = Math.max(...values, reference?.value ?? -Infinity);
    // A flat series still deserves a readable band, not a line on the floor.
    const padding = Math.max((max - min) * 0.15, 0.4);
    return niceBounds(min - padding, max + padding, 4);
  }, [values, reference]);

  if (data.length === 0) return null;

  return (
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
        const span = bounds.hi - bounds.lo || 1;

        const xAt = (i: number) =>
          PAD.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
        const yAt = (v: number) => PAD.top + plotH - ((v - bounds.lo) / span) * plotH;

        // Split at nulls so a gap in logging renders as a gap, not a straight line.
        const segments: { i: number; x: number; y: number }[][] = [];
        let current: { i: number; x: number; y: number }[] = [];
        data.forEach((point, i) => {
          if (point.y === null) {
            if (current.length) segments.push(current);
            current = [];
          } else {
            current.push({ i, x: xAt(i), y: yAt(point.y) });
          }
        });
        if (current.length) segments.push(current);

        const last = segments.at(-1)?.at(-1);
        const hoverPoint =
          hover !== null && data[hover]?.y !== null && data[hover] !== undefined
            ? { x: xAt(hover), y: yAt(data[hover]!.y as number) }
            : null;

        return (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`${seriesLabel} trend chart`}
              className="overflow-visible"
            >
              <defs>
                <linearGradient id={`line-wash-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={color} stopOpacity={0} />
                </linearGradient>
              </defs>

              {/* Grid — hairline, solid, recessive */}
              {bounds.ticks.map((tick) => (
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
                    {formatValue(tick)}
                  </AxisText>
                </g>
              ))}

              {reference && (
                <g>
                  <line
                    x1={PAD.left}
                    x2={width - PAD.right}
                    y1={yAt(reference.value)}
                    y2={yAt(reference.value)}
                    stroke={CHART_COLORS.axis}
                    strokeWidth={1}
                  />
                  <AxisText x={width - PAD.right} y={yAt(reference.value) - 6} anchor="end">
                    {reference.label}
                  </AxisText>
                </g>
              )}

              {segments.map((segment, index) => (
                <g key={index}>
                  {segment.length > 1 && (
                    <path
                      d={`${smoothPath(segment)} L ${segment.at(-1)!.x} ${PAD.top + plotH} L ${segment[0]!.x} ${PAD.top + plotH} Z`}
                      fill={`url(#line-wash-${gradientId})`}
                    />
                  )}
                  <path
                    d={smoothPath(segment)}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              ))}

              {/* End marker: 8px, with a 2px surface ring so it clears the line */}
              {last && (
                <circle
                  cx={last.x}
                  cy={last.y}
                  r={4}
                  fill={color}
                  stroke={CHART_COLORS.surface}
                  strokeWidth={2}
                />
              )}

              {hoverPoint && (
                <>
                  <line
                    x1={hoverPoint.x}
                    x2={hoverPoint.x}
                    y1={PAD.top}
                    y2={PAD.top + plotH}
                    stroke={CHART_COLORS.axis}
                    strokeWidth={1}
                  />
                  <circle
                    cx={hoverPoint.x}
                    cy={hoverPoint.y}
                    r={4.5}
                    fill={color}
                    stroke={CHART_COLORS.surface}
                    strokeWidth={2}
                  />
                </>
              )}

              {tickIndices(data.length, Math.min(5, data.length)).map((index) => (
                <AxisText key={index} x={xAt(index)} y={height - 4}>
                  {formatX(data[index]!.x)}
                </AxisText>
              ))}
            </svg>

            {hover !== null && data[hover] && data[hover]!.y !== null && (
              <ChartTooltip
                x={xAt(hover)}
                containerWidth={width}
                title={formatX(data[hover]!.x)}
                rows={[
                  {
                    label: seriesLabel,
                    value: formatValue(data[hover]!.y as number),
                    color,
                  },
                ]}
              />
            )}
          </>
        );
      }}
    </ChartCanvas>
  );
}
