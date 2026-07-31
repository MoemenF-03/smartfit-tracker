"use client";

import { cn } from "@/lib/utils";

/**
 * One numeric cell in a set row.
 *
 * Extracted from the live session so the template editor gets the same 40 px
 * tabular box without copying the class string — two copies drift, and these
 * grids sit next to each other in the same feature area.
 */
export function SetInput({
  value,
  onChange,
  placeholder,
  label,
  step,
  muted,
  carried,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  step?: string;
  muted?: boolean;
  /**
   * The value was carried over from a previous session rather than typed today.
   * Rendered dimmer so it reads as a memory, not a claim; the owner clears the
   * flag on first edit, at which point it renders as normal input.
   */
  carried?: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cn(
        "sf-tabular h-10 w-full rounded-lg border border-line bg-ink-850 px-2.5 text-center text-[14px] focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20",
        muted || carried ? "text-fg-muted" : "text-fg",
      )}
    />
  );
}
