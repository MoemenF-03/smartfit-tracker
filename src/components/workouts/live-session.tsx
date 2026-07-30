"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, GripVertical, Plus, Timer, Trash2, X } from "lucide-react";

import { createSession } from "@/app/(app)/workouts/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDuration, formatNumber } from "@/lib/format";
import { EXERCISE_LIBRARY, SESSION_TEMPLATES } from "@/lib/reference-data";
import { cn } from "@/lib/utils";

interface DraftSet {
  id: string;
  reps: string;
  weight: string;
  rest: string;
}

interface DraftExercise {
  id: string;
  name: string;
  sets: DraftSet[];
}

let counter = 0;
const uid = () => `draft-${counter++}`;

const newSet = (previous?: DraftSet): DraftSet => ({
  id: uid(),
  // Carry the last set forward — most people repeat load and reps.
  reps: previous?.reps ?? "",
  weight: previous?.weight ?? "",
  rest: "",
});

/**
 * The live workout screen.
 *
 * Everything stays in component state until Finish, so an abandoned session
 * leaves nothing behind. Rest time is measured rather than typed: the gap
 * between adding one set and the next *is* the rest, so it's written into the
 * set you just completed automatically.
 */
export function LiveSession({
  today,
  knownExercises,
}: {
  today: string;
  knownExercises: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [exercises, setExercises] = useState<DraftExercise[]>([]);
  const [query, setQuery] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  // Session clock
  const startedAt = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);
  // Timestamp of the most recently completed set — the rest clock's origin.
  const lastSetAt = useRef<number | null>(null);
  const [restElapsed, setRestElapsed] = useState(0);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
      setRestElapsed(
        lastSetAt.current === null ? 0 : Math.floor((Date.now() - lastSetAt.current) / 1000),
      );
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  // Warn before a refresh or tab close throws the session away.
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (exercises.length === 0) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [exercises.length]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = [
      ...knownExercises,
      ...EXERCISE_LIBRARY.map((e) => e.name).filter(
        (libraryName) =>
          !knownExercises.some((known) => known.toLowerCase() === libraryName.toLowerCase()),
      ),
    ];
    if (!q) return pool.slice(0, 8);
    return pool.filter((exercise) => exercise.toLowerCase().includes(q)).slice(0, 8);
  }, [query, knownExercises]);

  const totals = useMemo(() => {
    let sets = 0;
    let volume = 0;
    for (const exercise of exercises) {
      for (const set of exercise.sets) {
        const reps = Number(set.reps) || 0;
        const weight = Number(set.weight) || 0;
        if (reps > 0 || weight > 0) sets += 1;
        volume += reps * weight;
      }
    }
    return { sets, volume };
  }, [exercises]);

  function addExercise(exerciseName: string) {
    const trimmed = exerciseName.trim();
    if (!trimmed) return;
    setExercises((current) => [...current, { id: uid(), name: trimmed, sets: [newSet()] }]);
    setQuery("");
  }

  function removeExercise(id: string) {
    setExercises((current) => current.filter((exercise) => exercise.id !== id));
  }

  /** Adds a set and banks the rest interval into the set that just finished. */
  function addSet(exerciseId: string) {
    const now = Date.now();
    const restSeconds =
      lastSetAt.current === null ? 0 : Math.round((now - lastSetAt.current) / 1000);

    setExercises((current) =>
      current.map((exercise) => {
        if (exercise.id !== exerciseId) return exercise;
        const previous = exercise.sets.at(-1);
        const sets = exercise.sets.map((set, index) =>
          index === exercise.sets.length - 1 && restSeconds > 0 && set.rest === ""
            ? { ...set, rest: String(restSeconds) }
            : set,
        );
        return { ...exercise, sets: [...sets, newSet(previous)] };
      }),
    );

    lastSetAt.current = now;
    setRestElapsed(0);
  }

  function updateSet(exerciseId: string, setId: string, patch: Partial<DraftSet>) {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.map((set) => (set.id === setId ? { ...set, ...patch } : set)),
            }
          : exercise,
      ),
    );
    if (lastSetAt.current === null) lastSetAt.current = Date.now();
  }

  function removeSet(exerciseId: string, setId: string) {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? { ...exercise, sets: exercise.sets.filter((set) => set.id !== setId) }
          : exercise,
      ),
    );
  }

  function finish() {
    startTransition(async () => {
      const result = await createSession({
        name: name.trim() || "Workout",
        performedOn: today,
        durationSeconds: Math.floor((Date.now() - startedAt.current) / 1000),
        notes: notes.trim() || null,
        exercises: exercises.map((exercise) => ({
          name: exercise.name,
          sets: exercise.sets.map((set) => ({
            reps: Number(set.reps) || 0,
            weightKg: Number(set.weight) || 0,
            restSeconds: Number(set.rest) || 0,
          })),
        })),
      });

      // Success redirects to the new session; only failures return.
      if (result && !result.ok) toast.error("Couldn't save the workout", result.error);
    });
  }

  return (
    <div className="space-y-5 pb-32 lg:pb-8">
      {/* Session header */}
      <div className="sf-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="sf-eyebrow">Session in progress</p>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name this session"
              aria-label="Session name"
              list="session-templates"
              className="mt-2 w-full bg-transparent font-display text-[26px] font-semibold tracking-[-0.035em] text-fg placeholder:text-fg-faint focus:outline-none sm:text-[30px]"
            />
            <datalist id="session-templates">
              {SESSION_TEMPLATES.map((template) => (
                <option key={template} value={template} />
              ))}
            </datalist>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-line bg-ink-850 px-4 py-2.5">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-pulse-soft rounded-full bg-volt" />
            </span>
            <span className="sf-tabular font-mono text-[18px] font-medium text-fg">
              {formatDuration(elapsed)}
            </span>
          </div>
        </div>
      </div>

      {/* Exercises */}
      <AnimatePresence initial={false}>
        {exercises.map((exercise) => {
          const exerciseVolume = exercise.sets.reduce(
            (sum, set) => sum + (Number(set.reps) || 0) * (Number(set.weight) || 0),
            0,
          );

          return (
            <motion.section
              key={exercise.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="sf-card overflow-hidden"
            >
              <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
                <GripVertical className="size-4 shrink-0 text-fg-faint" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-display text-[15px] font-semibold tracking-tight text-fg">
                    {exercise.name}
                  </h3>
                  <p className="sf-tabular mt-0.5 font-mono text-[11px] text-fg-faint">
                    {exercise.sets.length} {exercise.sets.length === 1 ? "set" : "sets"} ·{" "}
                    {formatNumber(exerciseVolume)} kg volume
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeExercise(exercise.id)}
                  aria-label={`Remove ${exercise.name}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="px-4 py-3 sm:px-5">
                <div className="grid grid-cols-[1.75rem_1fr_1fr_1fr_2rem] items-center gap-2 pb-2">
                  <span className="sf-eyebrow">#</span>
                  <span className="sf-eyebrow">kg</span>
                  <span className="sf-eyebrow">Reps</span>
                  <span className="sf-eyebrow">Rest s</span>
                  <span className="sr-only">Remove set</span>
                </div>

                <div className="space-y-1.5">
                  {exercise.sets.map((set, index) => (
                    <div
                      key={set.id}
                      className="grid grid-cols-[1.75rem_1fr_1fr_1fr_2rem] items-center gap-2"
                    >
                      <span className="sf-tabular font-mono text-[12px] text-fg-faint">
                        {index + 1}
                      </span>
                      <SetInput
                        value={set.weight}
                        onChange={(value) => updateSet(exercise.id, set.id, { weight: value })}
                        placeholder="0"
                        label={`Set ${index + 1} weight in kilograms`}
                        step="0.5"
                      />
                      <SetInput
                        value={set.reps}
                        onChange={(value) => updateSet(exercise.id, set.id, { reps: value })}
                        placeholder="0"
                        label={`Set ${index + 1} reps`}
                      />
                      <SetInput
                        value={set.rest}
                        onChange={(value) => updateSet(exercise.id, set.id, { rest: value })}
                        placeholder="—"
                        label={`Set ${index + 1} rest in seconds`}
                        muted
                      />
                      <button
                        type="button"
                        onClick={() => removeSet(exercise.id, set.id)}
                        aria-label={`Remove set ${index + 1}`}
                        disabled={exercise.sets.length === 1}
                        className="grid size-8 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical disabled:pointer-events-none disabled:opacity-25"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => addSet(exercise.id)}
                  className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-[12.5px] font-medium text-fg-muted transition-colors hover:border-volt/40 hover:bg-volt/[0.05] hover:text-fg"
                >
                  <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
                  Add set
                </button>
              </div>
            </motion.section>
          );
        })}
      </AnimatePresence>

      {/* Exercise picker */}
      <div className="sf-card p-5 sm:p-6">
        <p className="sf-eyebrow">Add an exercise</p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            addExercise(query);
          }}
          className="mt-3 flex gap-2"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search or type a new exercise"
            aria-label="Exercise name"
            className="h-11 flex-1 rounded-xl border border-line bg-ink-850 px-3.5 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
          />
          <Button type="submit" variant="secondary" disabled={!query.trim()}>
            Add
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => addExercise(suggestion)}
              className="rounded-lg border border-line bg-ink-850 px-2.5 py-1.5 text-[12px] text-fg-muted transition-colors hover:border-volt/40 hover:bg-volt/[0.06] hover:text-fg"
            >
              {suggestion}
            </button>
          ))}
        </div>

        {exercises.length === 0 && (
          <p className="mt-4 text-[12.5px] leading-relaxed text-fg-faint">
            Pick your first movement. Rest time is measured automatically from the gap between
            sets — you only ever type weight and reps.
          </p>
        )}
      </div>

      {/* Notes */}
      <div className="sf-card p-5 sm:p-6">
        <label htmlFor="session-notes" className="sf-eyebrow">
          Session notes
        </label>
        <textarea
          id="session-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          placeholder="Felt strong on the top set. Left elbow a bit cranky on the last exercise."
          className="mt-3 w-full resize-y rounded-xl border border-line bg-ink-850 px-3.5 py-3 text-[14px] leading-relaxed text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
        />
      </div>

      {/* Sticky action bar */}
      <div
        className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-ink-950/92 px-4 py-3 backdrop-blur-xl lg:bottom-0 lg:left-[248px] lg:px-10"
        style={{ paddingBottom: "calc(0.75rem + var(--sf-safe-bottom))" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="hidden items-center gap-5 sm:flex">
            <Metric label="Sets" value={String(totals.sets)} />
            <Metric label="Volume" value={`${formatNumber(totals.volume)} kg`} />
            {lastSetAt.current !== null && (
              <Metric
                label="Rest"
                value={formatDuration(restElapsed)}
                icon={<Timer className="size-3" aria-hidden="true" />}
              />
            )}
          </div>

          <div className="flex flex-1 items-center gap-3 sm:hidden">
            <span className="sf-tabular font-mono text-[15px] font-medium text-fg">
              {formatDuration(elapsed)}
            </span>
            <span className="sf-tabular font-mono text-[12px] text-fg-faint">
              {totals.sets} sets · {formatNumber(totals.volume)} kg
            </span>
          </div>

          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={pending}>
              Discard
            </Button>
            <Button
              onClick={finish}
              loading={pending}
              disabled={totals.sets === 0}
              icon={<Check className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              Finish
            </Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => router.push("/workouts")}
        title="Discard this session?"
        description="Nothing has been saved yet. Every exercise and set on this screen will be lost."
        confirmLabel="Discard"
      />
    </div>
  );
}

function SetInput({
  value,
  onChange,
  placeholder,
  label,
  step,
  muted,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  step?: string;
  muted?: boolean;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={label}
      className={cn(
        "sf-tabular h-10 w-full rounded-lg border border-line bg-ink-850 px-2.5 text-center text-[14px] focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20",
        muted ? "text-fg-muted" : "text-fg",
      )}
    />
  );
}

function Metric({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <p className="sf-eyebrow flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="sf-tabular mt-1 font-mono text-[13.5px] font-medium text-fg">{value}</p>
    </div>
  );
}
