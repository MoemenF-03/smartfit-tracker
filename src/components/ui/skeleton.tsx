import { cn } from "@/lib/utils";

/**
 * Loading placeholders. Deliberately shaped like the content that will land —
 * a skeleton that matches the final layout reads as "almost there", a spinner
 * reads as "nothing is happening".
 */
export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div className={cn("animate-shimmer rounded-lg bg-ink-800", className)} style={style} />;
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn("sf-card p-5 sm:p-6", className)}>
      <Skeleton className="h-2.5 w-24" />
      <Skeleton className="mt-4 h-9 w-32" />
      <Skeleton className="mt-3 h-2.5 w-40" />
    </div>
  );
}

export function SkeletonChart({ className }: { className?: string }) {
  return (
    <div className={cn("sf-card p-5 sm:p-6", className)}>
      <Skeleton className="h-2.5 w-28" />
      <Skeleton className="mt-3 h-5 w-44" />
      <div className="mt-8 flex h-40 items-end gap-2">
        {[38, 62, 48, 74, 56, 88, 44, 66, 52, 80, 60, 70].map((height, index) => (
          <Skeleton key={index} className="flex-1 rounded-t-md" style={{ height: `${height}%` }} />
        ))}
      </div>
    </div>
  );
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="sf-card flex items-center gap-4 p-4">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-2.5 w-1/2" />
          </div>
          <Skeleton className="h-6 w-14" />
        </div>
      ))}
    </div>
  );
}
