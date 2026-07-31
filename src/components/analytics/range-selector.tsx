"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";

import { Segmented } from "@/components/ui/segmented";

const OPTIONS = [
  { value: "30" as const, labelKey: "days30" },
  { value: "90" as const, labelKey: "days90" },
  { value: "180" as const, labelKey: "months6" },
];

/** Range lives in the URL so a view can be linked and reloaded. */
export function RangeSelector({ value }: { value: string }) {
  const router = useRouter();
  const t = useTranslations("analytics");
  const [, startTransition] = useTransition();

  return (
    <Segmented
      options={OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }))}
      value={value as "30" | "90" | "180"}
      onChange={(next) => startTransition(() => router.push(`/analytics?range=${next}`))}
      ariaLabel={t("rangeAria")}
    />
  );
}
