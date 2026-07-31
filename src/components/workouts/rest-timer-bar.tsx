"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus, SkipForward, Volume2, VolumeX } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/format";
import { formatRestClock, type RestPhase } from "@/lib/rest";
import { cn } from "@/lib/utils";

/**
 * The label is the primary channel, not the colour — the surface going from
 * volt to warn says the same thing twice for people who see both, and once for
 * everyone else.
 */
const PHASE_KEY: Record<RestPhase, string> = {
  running: "phaseResting",
  overrun: "phaseRestComplete",
  stale: "phaseStillResting",
};

const PHASE_SHELL: Record<RestPhase, string> = {
  running: "border-volt/35 bg-volt/[0.07]",
  overrun: "border-warn/45 bg-warn/[0.10]",
  stale: "border-line-strong bg-ink-850",
};

const PHASE_READOUT: Record<RestPhase, string> = {
  running: "text-volt",
  overrun: "text-warn",
  stale: "text-fg-muted",
};

const PHASE_TRACK: Record<RestPhase, string> = {
  running: "bg-volt",
  overrun: "bg-warn",
  stale: "bg-line-strong",
};

/**
 * The countdown surface.
 *
 * Pure presentation: it never calls Date.now() and never schedules anything —
 * every number arrives as a prop from useRestTimer, so there is exactly one
 * clock in the session no matter how many times this renders.
 */
export function RestTimerBar({
  exerciseName,
  targetSeconds,
  remainingSeconds,
  phase,
  muted,
  onAdjust,
  onSkip,
  onToggleMute,
  onEditTarget,
}: {
  exerciseName: string;
  targetSeconds: number;
  remainingSeconds: number;
  phase: RestPhase;
  muted: boolean;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  onToggleMute: () => void;
  onEditTarget: () => void;
}) {
  const tw = useTranslations("workouts");
  const elapsed = targetSeconds - remainingSeconds;
  const progress =
    targetSeconds > 0 ? Math.min(100, Math.max(0, (elapsed / targetSeconds) * 100)) : 100;

  return (
    <div
      className={cn(
        "relative mx-auto mb-2.5 max-w-6xl overflow-hidden rounded-xl border px-3 py-2",
        PHASE_SHELL[phase],
      )}
    >
      <div className="flex items-center gap-3">
        {/* Ticking digits are aria-hidden: a per-second live region queues an
            unbounded backlog in most screen readers. Completion is announced
            once, through the assertive node at the bottom of this card. */}
        <span
          aria-hidden="true"
          className={cn(
            "sf-tabular shrink-0 font-mono text-[22px] font-semibold leading-none",
            PHASE_READOUT[phase],
          )}
        >
          {formatRestClock(remainingSeconds)}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium text-fg">
            {tw(PHASE_KEY[phase])} · {exerciseName}
          </p>
          <button
            type="button"
            onClick={onEditTarget}
            className="sf-tabular mt-0.5 font-mono text-[11px] text-fg-faint underline-offset-2 transition-colors hover:text-fg-muted hover:underline"
          >
            Target {formatDuration(targetSeconds)}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <NudgeButton
            label={tw("minus15")}
            onClick={() => onAdjust(-15)}
            icon={<Minus className="size-3" aria-hidden="true" strokeWidth={2.5} />}
          />
          <NudgeButton
            label={tw("plus15")}
            onClick={() => onAdjust(15)}
            icon={<Plus className="size-3" aria-hidden="true" strokeWidth={2.5} />}
          />
          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={muted}
            aria-label={muted ? tw("unmuteRest") : tw("muteRest")}
            className="grid size-8 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-ink-800 hover:text-fg"
          >
            {muted ? (
              <VolumeX className="size-4" aria-hidden="true" />
            ) : (
              <Volume2 className="size-4" aria-hidden="true" />
            )}
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onSkip}
            icon={<SkipForward className="size-3.5" aria-hidden="true" />}
          >
            {tw("skipRest")}
          </Button>
        </div>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-0.5 bg-line" aria-hidden="true">
        <div
          className={cn("h-full transition-[width] duration-500 ease-linear", PHASE_TRACK[phase])}
          style={{ width: `${progress}%` }}
        />
      </div>

      <p className="sr-only" aria-live="assertive" aria-atomic="true">
        {phase === "running" ? "" : `Rest complete, ${exerciseName}`}
      </p>
    </div>
  );
}

/** ±15 s. Icon-only, so the label carries the whole meaning. */
function NudgeButton({
  label,
  onClick,
  icon,
}: {
  label: string;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid size-8 place-items-center rounded-lg border border-line bg-ink-900/60 text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
    >
      {icon}
    </button>
  );
}
