"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronRight, Clock, Layers, Weight } from "lucide-react";

import { sessionSetCount, sessionVolume } from "@/lib/aggregate";
import { formatDateRelative, formatDurationShort, formatNumber } from "@/lib/format";
import type { SessionWithDetail } from "@/lib/types";

/** One row in any list of workouts — history, dashboard, search results. */
export function SessionRow({ session }: { session: SessionWithDetail }) {
  const t = useTranslations("workouts");
  const tc = useTranslations("common");
  const locale = useLocale();
  const volume = sessionVolume(session);
  const sets = sessionSetCount(session);
  const exercises = session.workout_exercises?.length ?? 0;

  return (
    <Link
      href={`/workouts/${session.id}`}
      className="sf-card group flex items-center gap-4 p-4 transition-colors hover:border-line-strong hover:bg-ink-850"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2.5">
          <h3 className="truncate font-display text-[15px] font-semibold tracking-tight text-fg">
            <bdi>{session.name}</bdi>
          </h3>
          <span className="shrink-0 font-mono text-[11px] uppercase tracking-wider text-fg-faint">
            {formatDateRelative(session.performed_on, locale, { today: tc("today"), yesterday: tc("yesterday") })}
          </span>
        </div>

        <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-fg-muted">
          <div className="flex items-center gap-1.5">
            <Layers className="size-3.5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
            <dt className="sr-only">{t("exercises", { count: exercises })}</dt>
            <dd className="sf-tabular">
              {t("exercises", { count: exercises })} · {t("sets", { count: sets })}
            </dd>
          </div>
          <div className="flex items-center gap-1.5">
            <Weight className="size-3.5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
            <dt className="sr-only">{t("volume")}</dt>
            <dd className="sf-tabular">{formatNumber(volume)} kg</dd>
          </div>
          {session.duration_seconds > 0 && (
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
              <dt className="sr-only">{t("duration")}</dt>
              <dd className="sf-tabular">{formatDurationShort(session.duration_seconds)}</dd>
            </div>
          )}
        </dl>
      </div>

      <ChevronRight
        className="size-4 shrink-0 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg-muted"
        aria-hidden="true"
      />
    </Link>
  );
}
