"use client";

import { motion } from "framer-motion";
import { useTranslations } from "next-intl";

import { CHART_COLORS } from "@/components/charts/chart-core";
import { clamp } from "@/lib/utils";
import { cn } from "@/lib/utils";

/**
 * Horizontal meter used for the macro rows. The track is a dim step of the
 * fill's own hue so the whole bar reads as one substance, and the numbers sit
 * beside the label — the colour is a repeat of information, never the carrier.
 */
export function Meter({
  label,
  value,
  target,
  color,
  unit = "g",
  delay = 0,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
  unit?: string;
  delay?: number;
}) {
  const ratio = target > 0 ? value / target : 0;
  const pct = clamp(ratio, 0, 1) * 100;
  const remaining = Math.round(target - value);
  const tm = useTranslations("macros");

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <span className="text-[13px] font-medium text-fg">{label}</span>
        </div>
        <span className="sf-tabular text-[12.5px] text-fg-muted">
          <span className="text-fg">{Math.round(value)}</span>
          <span className="text-fg-faint">
            {" / "}
            {Math.round(target)}
            {unit}
          </span>
        </span>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full"
        style={{ backgroundColor: `${color}22` }}
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
      >
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>

      <p className="text-[11.5px] text-fg-faint">
        {remaining > 0
          ? tm("gramsLeft", { amount: `${remaining}${unit}` })
          : tm("gramsOver", { amount: `${Math.abs(remaining)}${unit}` })}
      </p>
    </div>
  );
}

/**
 * Seven-day activity strip. A filled column means a session was trained; the
 * height is that day's share of the week's biggest session by volume.
 */
export function WeekStrip({
  days,
  className,
}: {
  days: { label: string; value: number; active: boolean }[];
  className?: string;
}) {
  const max = Math.max(...days.map((d) => d.value), 1);

  return (
    <div className={cn("flex items-end gap-1.5", className)}>
      {days.map((day, index) => {
        const height = day.active ? Math.max(18, (day.value / max) * 100) : 6;
        return (
          <div key={day.label + index} className="flex flex-1 flex-col items-center gap-2">
            <div className="flex h-16 w-full items-end">
              <motion.div
                className="w-full rounded-t-[4px]"
                style={{
                  backgroundColor: day.active ? CHART_COLORS.volt : CHART_COLORS.grid,
                  opacity: day.active ? 0.92 : 1,
                }}
                initial={{ height: 0 }}
                animate={{ height: `${height}%` }}
                transition={{ duration: 0.6, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-fg-faint">
              {day.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
