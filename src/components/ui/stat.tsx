import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Stat tile: label, value, optional delta.
 *
 * Value uses proportional figures (a large `121` set in tabular numerals looks
 * loose); columns of numbers elsewhere use `.sf-tabular` instead.
 */
export function Stat({
  label,
  value,
  unit,
  delta,
  icon: Icon,
  footer,
  className,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  delta?: { value: string; tone: "up" | "down" | "flat" };
  icon?: LucideIcon;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("sf-card p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="sf-eyebrow">{label}</p>
        {Icon && <Icon className="size-4 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />}
      </div>

      <p className="sf-metric mt-3 text-[26px] leading-none text-fg">
        {value}
        {unit && <span className="ml-1 font-sans text-[12px] font-medium text-fg-faint">{unit}</span>}
      </p>

      {delta && (
        <p
          className={cn(
            "sf-tabular mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium",
            delta.tone === "up" && "text-good",
            delta.tone === "down" && "text-serious",
            delta.tone === "flat" && "text-fg-faint",
          )}
        >
          {delta.value}
        </p>
      )}

      {footer && <div className="mt-2.5 text-[12px] text-fg-faint">{footer}</div>}
    </div>
  );
}
