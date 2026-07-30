import { cn } from "@/lib/utils";

/**
 * The mark: a progress arc that stops short of closing, with a bolt cut out of
 * the middle. It is the calorie ring reduced to a glyph — the app's core idea
 * at 24px.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-8", className)}
    >
      <circle cx="16" cy="16" r="13" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
      <path
        d="M16 3a13 13 0 0 1 11.9 7.8"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M17.6 8.8 11 17.4h4.2l-1 5.8 6.7-8.6h-4.3l1-5.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "font-display text-[15px] font-semibold tracking-[-0.02em] text-fg",
        className,
      )}
    >
      SmartFit
      <span className="ml-1 font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-fg-faint">
        Tracker
      </span>
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-7 text-volt" />
      <Wordmark />
    </div>
  );
}
