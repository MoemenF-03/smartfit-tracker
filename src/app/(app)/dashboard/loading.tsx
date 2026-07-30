import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-2.5 w-40" />
        <Skeleton className="h-9 w-64" />
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="sf-card p-6 lg:col-span-7">
          <Skeleton className="h-2.5 w-24" />
          <div className="mt-6 flex flex-col items-center gap-8 sm:flex-row">
            <Skeleton className="size-49 shrink-0 rounded-full" />
            <div className="w-full flex-1 space-y-6">
              {[0, 1, 2].map((row) => (
                <div key={row} className="space-y-2">
                  <Skeleton className="h-3 w-full max-w-40" />
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="sf-card space-y-4 p-6 lg:col-span-5">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>

        <div className="sf-card space-y-4 p-6 lg:col-span-5">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>

        <div className="sf-card space-y-4 p-6 lg:col-span-7">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-44 w-full rounded-xl" />
        </div>
      </div>

      <SkeletonRows rows={3} />
    </div>
  );
}
