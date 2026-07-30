"use client";

import { useMemo, useState } from "react";
import { Dumbbell, Search } from "lucide-react";

import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { SessionRow } from "@/components/workouts/session-row";
import type { SessionWithDetail } from "@/lib/types";

type Range = "all" | "week" | "month";

const RANGES = [
  { value: "all" as const, label: "All" },
  { value: "month" as const, label: "30 days" },
  { value: "week" as const, label: "7 days" },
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
        title="No sessions logged yet"
        description="Your training history lives here — every set, every rep, with volume and strength curves calculated for you. It starts with one workout."
        action={<ButtonLink href="/workouts/new">Start your first workout</ButtonLink>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sessions or exercises"
            aria-label="Search workouts"
            className="h-11 w-full rounded-xl border border-line bg-ink-900 pl-10 pr-3.5 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
          />
        </div>

        <Segmented
          options={RANGES}
          value={range}
          onChange={setRange}
          ariaLabel="Filter by date range"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="sf-card px-6 py-12 text-center">
          <p className="text-[14px] font-medium text-fg">Nothing matches that</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-muted">
            {query
              ? `No session in this range mentions "${query}".`
              : "No sessions in this date range."}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setRange("all");
            }}
            className="mt-4 text-[13px] font-medium text-volt underline-offset-4 hover:underline"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <p className="sf-tabular font-mono text-[11px] uppercase tracking-wider text-fg-faint">
            {filtered.length} {filtered.length === 1 ? "session" : "sessions"}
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
