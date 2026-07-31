"use client";

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { MIRROR_TIME_AXIS_IN_RTL } from "@/lib/locale";

import { cn } from "@/lib/utils";

/* ===========================================================================
   Shared chart machinery.

   Every chart in the app is hand-drawn SVG on top of these three things: a
   width measurement, a "nice" tick generator, and one tooltip shell. No chart
   library — the mark specs (2px lines, ≤24px bars with 4px caps, 2px surface
   gaps, hairline grid) are the design, and owning the SVG is the only way to
   hold them exactly.
   =========================================================================== */

/** Palette — the validated values. See globals.css for the validation note. */
export const CHART_COLORS = {
  surface: "#101114",
  grid: "#1c1f24",
  axis: "#2a2e35",
  muted: "#6e747e",
  volt: "#c6f24e",
  protein: "#3987e5",
  carbs: "#c98500",
  fats: "#d55181",
} as const;

export type SeriesKey = "protein" | "carbs" | "fats";

export const MACRO_META: { key: SeriesKey; labelKey: string; color: string }[] = [
  { key: "protein", labelKey: "protein", color: CHART_COLORS.protein },
  { key: "carbs", labelKey: "carbs", color: CHART_COLORS.carbs },
  { key: "fats", labelKey: "fats", color: CHART_COLORS.fats },
];

/** Width/height of an element, kept current through resizes. */
export function useMeasure<T extends HTMLElement>(): [
  RefObject<T | null>,
  { width: number; height: number },
] {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    // Seed the size synchronously on mount. ResizeObserver callbacks are
    // delivered during the rendering steps, which a browser skips entirely for
    // a background tab — without this, a chart opened in an unfocused tab would
    // stay blank until the tab is first looked at. It also saves a frame of
    // layout jank on the very first paint for everyone else.
    const rect = element.getBoundingClientRect();
    if (rect.width > 0) setSize({ width: rect.width, height: rect.height });

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize((current) =>
        Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1
          ? current
          : { width, height },
      );
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, size];
}

/**
 * Round axis ticks to human numbers (0 / 500 / 1,000) rather than whatever the
 * data max happens to be.
 *
 * The last tick is rounded *up* past `max`, never down to the nearest step
 * below it. Callers use `ticks.at(-1)` as the top of the y scale, so a top tick
 * short of the data would push the tallest bar or stacked band outside the
 * plot area entirely.
 */
export function niceTicks(max: number, count = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const rawStep = max / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const stepMultiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = stepMultiplier * magnitude;

  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = 0; value <= top + step * 0.001; value += step) {
    ticks.push(Math.round(value * 1000) / 1000);
  }
  return ticks.length >= 2 ? ticks : [0, step];
}

/** Ticks for a band that does not start at zero (body weight). */
export function niceBounds(min: number, max: number, count = 4): { ticks: number[]; lo: number; hi: number } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { ticks: [0, 1], lo: 0, hi: 1 };
  if (max - min < 1e-6) {
    const lo = min - 1;
    const hi = max + 1;
    return { ticks: [lo, min, hi], lo, hi };
  }
  const span = max - min;
  const rawStep = span / count;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const stepMultiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = stepMultiplier * magnitude;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = lo; value <= hi + step * 0.001; value += step) {
    ticks.push(Math.round(value * 1000) / 1000);
  }
  return { ticks, lo, hi };
}

/** Evenly-spaced subset of indices, always including first and last. */
export function tickIndices(length: number, desired: number): number[] {
  if (length <= desired) return Array.from({ length }, (_, i) => i);
  const step = (length - 1) / (desired - 1);
  const out = new Set<number>();
  for (let i = 0; i < desired; i++) out.add(Math.round(i * step));
  return [...out].sort((a, b) => a - b);
}

/** Catmull-Rom → cubic Bézier. Smooths trend lines without overshooting. */
export function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`;

  let d = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

/** Container that reports its width and reserves height so nothing jumps. */
export function ChartCanvas({
  height,
  children,
  className,
  onPointerMove,
  onPointerLeave,
}: {
  height: number;
  className?: string;
  children: (width: number) => ReactNode;
  onPointerMove?: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPointerLeave?: () => void;
}) {
  const [ref, { width }] = useMeasure<HTMLDivElement>();

  /**
   * Chart geometry is pinned LTR in every locale.
   *
   * Time reads left-to-right here even under `dir="rtl"` — see
   * MIRROR_TIME_AXIS_IN_RTL. Without this the inherited direction flips how the
   * browser resolves `text-anchor` on the axis and reference labels, and they
   * render off the edge of the plot.
   */
  const dir = MIRROR_TIME_AXIS_IN_RTL ? undefined : ("ltr" as const);

  return (
    <div
      ref={ref}
      dir={dir}
      className={cn("relative w-full touch-pan-y", className)}
      style={{ height }}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {width > 0 && children(width)}
    </div>
  );
}

/** Floating readout. Positioned by the caller; flips side near the edges. */
export function ChartTooltip({
  x,
  containerWidth,
  title,
  rows,
}: {
  x: number;
  containerWidth: number;
  title: string;
  rows: { label: string; value: string; color?: string }[];
}) {
  const width = 168;
  const left = Math.min(Math.max(x - width / 2, 0), Math.max(containerWidth - width, 0));

  return (
    <div
      className="pointer-events-none absolute top-0 z-10 rounded-xl border border-line-strong bg-ink-850/95 px-3 py-2.5 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.9)] backdrop-blur-md"
      style={{ left, width }}
    >
      <p className="sf-eyebrow mb-2">{title}</p>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center gap-2">
            {row.color && (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: row.color }}
                aria-hidden="true"
              />
            )}
            <span className="flex-1 truncate text-[12px] text-fg-muted">{row.label}</span>
            <span className="sf-tabular text-[12.5px] font-medium text-fg">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Identity key for two or more series — never rely on colour matching alone. */
export function ChartLegend({
  items,
  className,
}: {
  items: { label: string; color: string }[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-4 gap-y-1.5", className)}>
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-2">
          <span
            className="size-2.5 rounded-[3px]"
            style={{ backgroundColor: item.color }}
            aria-hidden="true"
          />
          <span className="text-[12px] text-fg-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** Axis tick text — muted ink, mono, tabular. Never the series colour. */
export function AxisText({
  x,
  y,
  anchor = "middle",
  children,
}: {
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fill={CHART_COLORS.muted}
      fontSize={10.5}
      fontFamily="var(--font-mono)"
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {children}
    </text>
  );
}
