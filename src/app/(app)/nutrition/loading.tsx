import { Skeleton, SkeletonChart } from "@/components/ui/skeleton";

export default function NutritionLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-9 w-72" />
        </div>
        <Skeleton className="h-12 w-64 rounded-xl" />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="sf-card p-6 lg:col-span-5">
          <div className="flex flex-col items-center gap-7 sm:flex-row">
            <Skeleton className="size-40 shrink-0 rounded-full" />
            <div className="w-full flex-1 space-y-5">
              {[0, 1, 2].map((row) => (
                <div key={row} className="space-y-2">
                  <Skeleton className="h-3 w-full max-w-32" />
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
          <Skeleton className="mt-6 h-16 w-full rounded-xl" />
        </div>

        <div className="space-y-3 lg:col-span-7">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="sf-card p-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="mt-4 h-3 w-full max-w-sm" />
            </div>
          ))}
        </div>
      </div>

      <SkeletonChart />
    </div>
  );
}
