"use client";

// Must be a Client Component: it hands number-formatting *functions* to
// <LineChart>, and functions cannot cross the server/client boundary. Every
// chart wrapper in the app is a Client Component for the same reason.

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Scale } from "lucide-react";

import { LineChart } from "@/components/charts/line-chart";
import { formatDayTick, formatWeight } from "@/lib/format";
import type { WeightLog } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Body weight over the recent window.
 *
 * Direction is reported against the goal, not in the abstract — losing weight
 * on a cut is progress; the same line during a bulk is not.
 */
export function WeightTrend({
  logs,
  goal,
}: {
  logs: WeightLog[];
  goal: "bulking" | "shredding" | "maintenance";
}) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const recent = logs.slice(-30);
  const latest = recent.at(-1);
  const first = recent[0];
  const change = latest && first ? Number(latest.weight_kg) - Number(first.weight_kg) : 0;

  const desirable =
    goal === "bulking" ? change > 0.1 : goal === "shredding" ? change < -0.1 : Math.abs(change) < 0.6;

  return (
    <section className="sf-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">{t("bodyWeight")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {latest ? formatWeight(Number(latest.weight_kg), locale) : t("notLoggedYet")}
          </h2>
        </div>
        <Link
          href="/profile"
          aria-label={t("logWeight")}
          className="grid size-9 place-items-center rounded-lg border border-line bg-ink-850 text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
        >
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {recent.length < 2 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-line-strong px-4 py-10 text-center">
          <Scale className="size-5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
          <p className="mt-3 text-[13.5px] font-medium text-fg">{t("onePointNotTrend")}</p>
          <p className="mt-1 max-w-[30ch] text-[12.5px] leading-relaxed text-fg-muted">
            {t("onePointBody")}
          </p>
          <Link
            href="/profile"
            className="mt-4 flex h-9 items-center rounded-lg border border-line-strong bg-ink-850 px-3.5 text-[12.5px] font-medium text-fg transition-colors hover:bg-ink-800"
          >
            {t("logWeight")}
          </Link>
        </div>
      ) : (
        <>
          <p
            className={cn(
              "sf-tabular mt-2 text-[12.5px] font-medium",
              desirable ? "text-good" : "text-fg-muted",
            )}
          >
            {t("weightChange", { change: `${change > 0 ? "+" : ""}${change.toFixed(1)}`, count: recent.length })}
          </p>

          <div className="mt-5">
            <LineChart
              data={recent.map((log) => ({ x: log.logged_on, y: Number(log.weight_kg) }))}
              height={188}
              formatValue={(value) => value.toFixed(1)}
              formatX={(iso) => formatDayTick(iso, locale)}
              seriesLabel={t("bodyWeight")}
            />
          </div>
        </>
      )}
    </section>
  );
}
