import { Skeleton, SkeletonChart } from "@/components/ui/skeleton";

export default function AnalyticsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="h-9 w-56" />
          <Skeleton className="h-3 w-96 max-w-full" />
        </div>
        <Skeleton className="h-11 w-64 rounded-xl" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SkeletonChart />
        <SkeletonChart />
        <SkeletonChart />
        <SkeletonChart />
      </div>

      <div className="sf-card p-6">
        <Skeleton className="h-2.5 w-32" />
        <div className="mt-5 space-y-3">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-6 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
