"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A large, tappable radio. Used for gender, activity level and goal — choices
 * that deserve description text and a 44px+ target rather than a select.
 */
export function OptionCard({
  selected,
  onSelect,
  title,
  description,
  meta,
  icon,
  className,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  /** Right-aligned figure, e.g. the activity multiplier. */
  meta?: string;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "group relative flex w-full items-center gap-3.5 rounded-xl border p-4 text-left transition-all duration-150",
        selected
          ? "border-volt/55 bg-volt/[0.07]"
          : "border-line bg-ink-850 hover:border-line-strong hover:bg-ink-800",
        className,
      )}
    >
      {icon && (
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-lg border transition-colors",
            selected
              ? "border-volt/40 bg-volt/10 text-volt"
              : "border-line bg-ink-900 text-fg-muted",
          )}
        >
          {icon}
        </span>
      )}

      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium leading-snug text-fg">{title}</span>
        {description && (
          <span className="mt-0.5 block text-[12.5px] leading-snug text-fg-muted">
            {description}
          </span>
        )}
      </span>

      {meta && (
        <span className="sf-tabular shrink-0 font-mono text-[12px] text-fg-faint">{meta}</span>
      )}

      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border transition-all",
          selected ? "border-volt bg-volt text-volt-ink" : "border-line-strong text-transparent",
        )}
        aria-hidden="true"
      >
        <Check className="size-3" strokeWidth={3} />
      </span>
    </button>
  );
}
