import { Skeleton } from "@/components/ui/skeleton";

export default function MealTemplatesLoading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-3 w-24" />

      <div className="space-y-3">
        <Skeleton className="h-2.5 w-20" />
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-3 w-96 max-w-full" />
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-9 w-36 rounded-xl" />
        </div>

        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="sf-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-2.5 w-64 max-w-full" />
                <Skeleton className="h-2.5 w-28" />
              </div>
              <Skeleton className="h-9 w-40 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
