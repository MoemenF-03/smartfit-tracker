import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Empty states are a screen in their own right, not an apology. Each one names
 * what is missing, says why it's worth adding, and offers the single action
 * that fills it.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "sf-card flex flex-col items-center px-6 py-14 text-center animate-fade-up",
        className,
      )}
    >
      <div className="relative mb-5">
        {/* Concentric rings echo the calorie ring — the app's core motif. */}
        <div className="absolute -inset-6 rounded-full border border-line/70" aria-hidden="true" />
        <div className="absolute -inset-3 rounded-full border border-line" aria-hidden="true" />
        <div className="relative grid size-12 place-items-center rounded-full border border-line-strong bg-ink-850">
          <Icon className="size-5 text-fg-muted" aria-hidden="true" strokeWidth={1.75} />
        </div>
      </div>
      <h3 className="font-display text-[17px] font-semibold tracking-tight text-fg">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-[13.5px] leading-relaxed text-fg-muted">
        {description}
      </p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
