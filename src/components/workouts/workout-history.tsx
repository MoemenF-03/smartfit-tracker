"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Dumbbell, Search } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { SessionRow } from "@/components/workouts/session-row";
import type { SessionWithDetail } from "@/lib/types";

type Range = "all" | "week" | "month";

const RANGES = [
  { value: "all" as const, labelKey: "all" },
  { value: "month" as const, labelKey: "days30" },
  { value: "week" as const, labelKey: "days7" },
];

/**
 * Searchable history. Filtering happens client-side because the whole list is
 * already loaded — at a few hundred sessions this is instant and avoids a
 * round trip per keystroke.
 */
export function WorkoutHistory({
  sessions,
  today,
}: {
  sessions: SessionWithDetail[];
  today: string;
}) {
  const [query, setQuery] = useState("");
  const t = useTranslations("workouts");
  const [range, setRange] = useState<Range>("all");

  const cutoff = useMemo(() => {
    if (range === "all") return null;
    const date = new Date(`${today}T00:00:00`);
    date.setDate(date.getDate() - (range === "week" ? 6 : 29));
    return date.toISOString().slice(0, 10);
  }, [range, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((session) => {
      if (cutoff && session.performed_on < cutoff) return false;
      if (!q) return true;
      if (session.name.toLowerCase().includes(q)) return true;
      // Searching by movement is how people actually find a session.
      return (session.workout_exercises ?? []).some((exercise) =>
        exercise.name.toLowerCase().includes(q),
      );
    });
  }, [sessions, query, cutoff]);

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={Dumbbell}
        title={t("emptyTitle")}
        description={t("emptyBody")}
        action={<ButtonLink href="/workouts/new">{t("emptyCta")}</ButtonLink>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("search")}
            aria-label={t("searchAria")}
            className="h-11 w-full rounded-xl border border-line bg-ink-900 ps-10 pe-3.5 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
          />
        </div>

        <Segmented
          options={RANGES.map((r) => ({ value: r.value, label: t(r.labelKey) }))}
          value={range}
          onChange={setRange}
          ariaLabel={t("filterAria")}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="sf-card px-6 py-12 text-center">
          <p className="text-[14px] font-medium text-fg">{t("noMatch")}</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-muted">
            {query
              ? t("noMatchQuery", { query })
              : t("noMatchRange")}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setRange("all");
            }}
            className="mt-4 text-[13px] font-medium text-volt underline-offset-4 hover:underline"
          >
            {t("clearFilters")}
          </button>
        </div>
      ) : (
        <>
          <p className="sf-tabular font-mono text-[11px] uppercase tracking-wider text-fg-faint">
            {t("sessionCount", { count: filtered.length })}
          </p>
          <div className="space-y-2">
            {filtered.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
