"use client";

import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { CHART_COLORS } from "@/components/charts/chart-core";
import { clamp } from "@/lib/utils";

interface ProgressRingProps {
  /** Consumed so far. */
  value: number;
  /** The day's target. */
  target: number;
  size?: number;
  thickness?: number;
  color?: string;
  /** Rendered in the middle of the ring. */
  children?: ReactNode;
  /** Second, thinner arc drawn inside — used for "of which protein". */
  inner?: { value: number; target: number; color: string; label: string };
}

/**
 * The calorie ring — the app's hero mark.
 *
 * The track is a dim step of the fill's own ramp so the remaining budget reads
 * as the same substance as the consumed part. Past 100% the arc switches to the
 * warning step, and the caller always prints the numbers underneath, so colour
 * is never the only thing saying "you went over".
 */
export function ProgressRing({
  value,
  target,
  size = 208,
  thickness = 14,
  color = CHART_COLORS.volt,
  children,
  inner,
}: ProgressRingProps) {
  const ta = useTranslations("analytics");
  const safeTarget = target > 0 ? target : 1;
  const ratio = value / safeTarget;
  const progress = clamp(ratio, 0, 1);
  const over = ratio > 1.02;
  const arcColor = over ? "#fab219" : color;

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  const innerRadius = radius - thickness - 6;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerProgress = inner ? clamp(inner.value / (inner.target || 1), 0, 1) : 0;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={ta("percentOfTarget", { percent: Math.round(ratio * 100) })}
        className="-rotate-90"
      >
        <defs>
          <linearGradient id="ring-fill" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={arcColor} stopOpacity={0.75} />
            <stop offset="100%" stopColor={arcColor} stopOpacity={1} />
          </linearGradient>
        </defs>

        {/* Track: the unfilled budget */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={arcColor}
          strokeOpacity={0.13}
          strokeWidth={thickness}
        />

        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#ring-fill)"
          strokeWidth={thickness}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - progress) }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />

        {inner && innerRadius > 10 && (
          <>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={innerRadius}
              fill="none"
              stroke={inner.color}
              strokeOpacity={0.14}
              strokeWidth={4}
            />
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={innerRadius}
              fill="none"
              stroke={inner.color}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={innerCircumference}
              initial={{ strokeDashoffset: innerCircumference }}
              animate={{ strokeDashoffset: innerCircumference * (1 - innerProgress) }}
              transition={{ duration: 1.1, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            />
          </>
        )}
      </svg>

      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
