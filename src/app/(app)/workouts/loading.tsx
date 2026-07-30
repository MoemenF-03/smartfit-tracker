import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";

export default function WorkoutsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-3 w-80" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-28 rounded-xl" />
          <Skeleton className="h-11 w-32 rounded-xl" />
        </div>
      </div>

      <div className="flex justify-between gap-3">
        <Skeleton className="h-11 w-full max-w-xs rounded-xl" />
        <Skeleton className="h-11 w-52 rounded-xl" />
      </div>

      <SkeletonRows rows={5} />
    </div>
  );
}
