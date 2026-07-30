"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { Segmented } from "@/components/ui/segmented";

const OPTIONS = [
  { value: "30" as const, label: "30 days" },
  { value: "90" as const, label: "90 days" },
  { value: "180" as const, label: "6 months" },
];

/** Range lives in the URL so a view can be linked and reloaded. */
export function RangeSelector({ value }: { value: string }) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  return (
    <Segmented
      options={OPTIONS}
      value={value as "30" | "90" | "180"}
      onChange={(next) => startTransition(() => router.push(`/analytics?range=${next}`))}
      ariaLabel="Chart date range"
    />
  );
}
