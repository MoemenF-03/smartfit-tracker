import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { format } from "date-fns";
import { ArrowUpRight, Dumbbell } from "lucide-react";

import { WeekStrip } from "@/components/charts/meters";
import { sessionSetCount, sessionVolume } from "@/lib/aggregate";
import {
  dateFnsLocaleFor,
  formatDurationShort,
  formatNumber,
  parseDateOnly,
} from "@/lib/format";
import type { SessionWithDetail } from "@/lib/types";
import { sumBy } from "@/lib/utils";

/**
 * This week at a glance: which days were trained, and what that added up to.
 * Volume is Σ reps × weight, the standard load metric.
 */
export async function WeekTraining({
  sessions,
  days,
}: {
  sessions: SessionWithDetail[];
  /** Monday-first ISO dates for the current week. */
  days: string[];
}) {
  const [t, locale] = await Promise.all([getTranslations("dashboard"), getLocale()]);
  const strip = days.map((day) => {
    const daySessions = sessions.filter((s) => s.performed_on === day);
    return {
      label: format(parseDateOnly(day), "EEEEE", { locale: dateFnsLocaleFor(locale) }),
      value: sumBy(daySessions, sessionVolume),
      active: daySessions.length > 0,
    };
  });

  const totalVolume = sumBy(sessions, sessionVolume);
  const totalSets = sumBy(sessions, sessionSetCount);
  const totalTime = sumBy(sessions, (s) => s.duration_seconds);

  return (
    <section className="sf-card flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">{t("thisWeek")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("trainingLoad")}
          </h2>
        </div>
        <Link
          href="/workouts"
          aria-label={t("viewAll")}
          className="grid size-9 place-items-center rounded-lg border border-line bg-ink-850 text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
        >
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      {sessions.length === 0 ? (
        <div className="mt-6 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line-strong px-4 py-9 text-center">
          <Dumbbell className="size-5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
          <p className="mt-3 text-[13.5px] font-medium text-fg">{t("noSessionsThisWeek")}</p>
          <p className="mt-1 max-w-[22ch] text-[12.5px] leading-relaxed text-fg-muted">
            {t("noSessionsBody")}
          </p>
          <Link
            href="/workouts/new"
            className="mt-4 flex h-9 items-center rounded-lg bg-volt px-3.5 text-[12.5px] font-semibold text-volt-ink transition-colors hover:bg-[#d3fb63]"
          >
            {t("startWorkout")}
          </Link>
        </div>
      ) : (
        <>
          <div className="mt-6">
            <WeekStrip days={strip} />
          </div>

          <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
            <Cell label={t("sessions")} value={String(sessions.length)} />
            <Cell label={t("totalSets")} value={String(totalSets)} />
            <Cell label={t("volume")} value={`${formatNumber(totalVolume, locale)} kg`} />
          </dl>

          <p className="mt-4 text-[12px] text-fg-faint">
            {t("underTheBar", { duration: formatDurationShort(totalTime) })}
          </p>
        </>
      )}
    </section>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-ink-900 px-3 py-3.5">
      <dt className="sf-eyebrow">{label}</dt>
      <dd className="sf-metric mt-1.5 text-[17px] text-fg">{value}</dd>
    </div>
  );
}
