import { Skeleton } from "@/components/ui/skeleton";

export default function TemplatesLoading() {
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
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-2.5 w-56 max-w-full" />
              </div>
              <Skeleton className="h-9 w-40 rounded-xl" />
            </div>
            <div className="mt-3 flex gap-1.5">
              <Skeleton className="h-6 w-24 rounded-lg" />
              <Skeleton className="h-6 w-28 rounded-lg" />
              <Skeleton className="h-6 w-20 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
