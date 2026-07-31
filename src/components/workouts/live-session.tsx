"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  Check,
  ClipboardList,
  GripVertical,
  Plus,
  Sparkles,
  Timer,
  Trash2,
  X,
} from "lucide-react";

import { createSession, saveRestTarget } from "@/app/(app)/workouts/actions";
import { suggestTrainingAction } from "@/app/(app)/workouts/ai-actions";
import {
  getTemplatePrefill,
  saveWorkoutTemplate,
} from "@/app/(app)/workouts/templates/actions";
import type { LoadedTrainingSuggestion } from "@/lib/ai/coach";
import { Button, ButtonLink } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { RestTargetDialog } from "@/components/workouts/rest-target-dialog";
import { RestTimerBar } from "@/components/workouts/rest-timer-bar";
import { SetInput } from "@/components/workouts/set-input";
import {
  TemplateEditorDialog,
  type TemplateDraft,
} from "@/components/workouts/template-editor-dialog";
import { useRestTimer } from "@/hooks/use-rest-timer";
import { mergeExercisePool, normalizeExerciseKey } from "@/lib/exercise-key";
import { formatDayTick, formatDuration, formatNumber } from "@/lib/format";
import { repsFromTarget } from "@/lib/training-load";
import { SESSION_TEMPLATES } from "@/lib/reference-data";
import { resolveRestTarget } from "@/lib/rest";
import type { PrefillExercise, TemplatePrefill, TemplateSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { FieldErrors } from "@/lib/validation";

interface DraftSet {
  id: string;
  reps: string;
  weight: string;
  rest: string;
  /**
   * Wall-clock ms this set was marked complete, or null while it is still open.
   * The chain of these timestamps *is* the rest measurement — there is no
   * second clock anywhere in this component.
   */
  doneAt: number | null;
  /**
   * The rest cell was measured by the engine rather than typed by the lifter.
   * It is the difference between an observation we may recompute and an edit we
   * must never overwrite.
   */
  restAuto: boolean;
  /** Weight/reps came from a previous session, not from today. Rendered muted. */
  carried: boolean;
  /**
   * The weight was proposed by the coach — computed from this lifter's own
   * estimated 1RM, never lifted. Distinct from `carried`, which is a memory of
   * something that actually happened; this is a suggestion about something that
   * has not. Both render dim, and both clear the moment the box is touched.
   */
  suggested: boolean;
}

interface DraftExercise {
  id: string;
  name: string;
  sets: DraftSet[];
  /** ISO date of the session the carried numbers came from, when there is one. */
  lastPerformedOn: string | null;
  /** "105 kg × 8" — the heaviest carried set, frozen at seed time. */
  lastTopSet: string | null;
  /**
   * The template's rest hint for this movement, 0 when it did not set one. It
   * is the top rung of resolveRestTarget's ladder and is never a DraftSet value.
   */
  targetRestSeconds: number;
}

let counter = 0;
const uid = () => `draft-${counter++}`;

const newSet = (previous?: DraftSet): DraftSet => ({
  id: uid(),
  // Carry the last set forward — most people repeat load and reps.
  reps: previous?.reps ?? "",
  weight: previous?.weight ?? "",
  rest: "",
  restAuto: false,
  // Never inherited: a fresh set has not happened yet, whatever the one above
  // it did.
  doneAt: null,
  // The copied numbers are exactly as carried as the ones they came from.
  carried: previous?.carried ?? false,
  suggested: previous?.suggested ?? false,
});

/**
 * PostgREST hands `numeric` over as a string and the prefill crosses a server
 * action boundary, so a box could otherwise fill with something that looks fine
 * and reads as 0 in finish().
 */
function cellValue(value: number | null): string {
  if (value === null) return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? String(parsed) : "";
}

/** "105 kg × 8" from the heaviest set the prefill actually carried. */
function topSetLabel(exercise: PrefillExercise): string | null {
  let best: { weight: number; reps: number } | null = null;
  for (const set of exercise.sets) {
    if (!set.carried) continue;
    const weight = Number(set.weightKg ?? 0);
    const reps = Number(set.reps ?? 0);
    if (!Number.isFinite(weight) || !Number.isFinite(reps)) continue;
    if (best === null || weight > best.weight) best = { weight, reps };
  }
  if (best === null) return null;
  if (best.weight <= 0) return best.reps > 0 ? `${best.reps} reps` : null;
  return best.reps > 0 ? `${best.weight} kg × ${best.reps}` : `${best.weight} kg`;
}

/**
 * Template + history → editable rows.
 *
 * Weight and reps only. A prefilled rest string would permanently disable the
 * measurement below, which by design only ever writes into an empty cell.
 */
function draftFromPrefill(prefill: TemplatePrefill | null): DraftExercise[] {
  if (!prefill) return [];
  return prefill.exercises.map((exercise) => ({
    id: uid(),
    name: exercise.name,
    lastPerformedOn: exercise.lastPerformedOn,
    lastTopSet: topSetLabel(exercise),
    targetRestSeconds: exercise.targetRestSeconds,
    sets: exercise.sets.map((set) => ({
      id: uid(),
      weight: cellValue(set.weightKg),
      reps: cellValue(set.reps),
      rest: "",
      restAuto: false,
      doneAt: null,
      carried: set.carried,
      // A template seed is a plan the lifter wrote themselves, not a coach's
      // proposal — it renders as an ordinary value.
      suggested: false,
    })),
  }));
}

/** The most recently completed set of an exercise — the rest clock's origin. */
function lastCompleted(sets: readonly DraftSet[], before: number): DraftSet | null {
  let best: DraftSet | null = null;
  for (const set of sets) {
    if (set.doneAt === null || set.doneAt >= before) continue;
    if (best === null || set.doneAt > (best.doneAt ?? 0)) best = set;
  }
  return best;
}

/**
 * What actually lands in `rest_seconds`.
 *
 * A hand-typed rest always wins — the engine only ever fills an empty cell, so
 * `restAuto` is precisely "this number is a measurement, not an edit". Otherwise
 * it is the raw wall-clock gap between two completions, which is why skipping,
 * muting or nudging the countdown by 15 s all leave the record identical: the
 * target is an intention, this is an observation.
 */
function recordedRest(set: DraftSet, next: DraftSet | undefined): number {
  if (set.rest !== "" && !set.restAuto) return Math.max(0, Math.round(Number(set.rest) || 0));
  if (set.doneAt !== null && next?.doneAt != null) {
    return Math.max(0, Math.round((next.doneAt - set.doneAt) / 1000));
  }
  return Math.max(0, Math.round(Number(set.rest) || 0));
}

/** "+5%" / "−5%". The sign is the whole message, so it is never dropped. */
function formatSignedPct(pct: number): string {
  return `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
}

/** Most-repeated rep count across the scored sets; ties go to the earliest. */
function modalReps(sets: readonly DraftSet[]): number {
  const counts = new Map<number, number>();
  let best = 0;
  let bestCount = 0;
  for (const set of sets) {
    const reps = Math.max(0, Math.round(Number(set.reps) || 0));
    if (reps <= 0) continue;
    const count = (counts.get(reps) ?? 0) + 1;
    counts.set(reps, count);
    if (count > bestCount) {
      best = reps;
      bestCount = count;
    }
  }
  return best;
}

/**
 * The live workout screen.
 *
 * Everything stays in component state until Finish, so an abandoned session
 * leaves nothing behind. Rest is measured rather than typed: tapping a set's
 * number stamps the wall clock, banks the real gap into the set that just
 * finished and starts a countdown toward that exercise's target. The target is
 * only ever a target — what gets saved is the gap.
 */
export function LiveSession({
  today,
  knownExercises,
  aiEnabled,
  restTargets,
  prefill,
  templates,
}: {
  today: string;
  knownExercises: string[];
  /** False when GEMINI_API_KEY isn't set — the coach hides itself. */
  aiEnabled: boolean;
  /** Saved rest defaults, keyed by normalizeExerciseKey(name). */
  restTargets: Record<string, number>;
  /** Set when the page was opened as /workouts/new?template=<id>. */
  prefill: TemplatePrefill | null;
  templates: TemplateSummary[];
}) {
  const router = useRouter();
  const toast = useToast();
  const tw = useTranslations("workouts");
  const locale = useLocale();
  const tpl = useTranslations("templates");
  const [pending, startTransition] = useTransition();

  // Seeded with lazy initialisers so a prefill lands before the first paint and
  // is never re-applied by an effect that would stomp an edit.
  const [name, setName] = useState(() => prefill?.templateName ?? "");
  const [notes, setNotes] = useState("");
  const [exercises, setExercises] = useState<DraftExercise[]>(() => draftFromPrefill(prefill));
  const [templateId, setTemplateId] = useState<string | null>(prefill?.templateId ?? null);
  const [templateNote, setTemplateNote] = useState<string | null>(prefill?.notes ?? null);

  const [query, setQuery] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [plan, setPlan] = useState<LoadedTrainingSuggestion | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planning, startPlanning] = useTransition();
  const [applying, startApplying] = useTransition();

  // Rest engine. `targets` is session-local so a change applies on the next tap
  // rather than after a round trip; the persist below is fire-and-forget.
  const [targets, setTargets] = useState<Record<string, number>>(restTargets);
  const [restState, restApi] = useRestTimer();
  const [restTargetFor, setRestTargetFor] = useState<string | null>(null);
  const [, startRestSaving] = useTransition();

  // Save-as-template.
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [templateErrors, setTemplateErrors] = useState<FieldErrors>();
  const [savingTemplate, startSavingTemplate] = useTransition();

  // Session clock. Already timestamp-based off a ref, which is why it survives a
  // backgrounded tab — do not regress it to an accumulator.
  const startedAt = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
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
    // The pool build now lives in exercise-key.ts so the template editor offers
    // exactly the same list — it was lifted verbatim, not rewritten.
    const pool = mergeExercisePool(knownExercises);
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

  /** The exercise the running rest belongs to, found through the anchor set. */
  const restingExercise = useMemo(() => {
    if (restState.anchorSetId === null) return null;
    return (
      exercises.find((exercise) =>
        exercise.sets.some((set) => set.id === restState.anchorSetId),
      ) ?? null
    );
  }, [exercises, restState.anchorSetId]);

  const dialogExercise = exercises.find((exercise) => exercise.id === restTargetFor) ?? null;

  function targetFor(exercise: DraftExercise): number {
    return resolveRestTarget(exercise.name, targets, exercise.targetRestSeconds);
  }

  function addExercise(exerciseName: string) {
    const trimmed = exerciseName.trim();
    if (!trimmed) return;
    setExercises((current) => [
      ...current,
      {
        id: uid(),
        name: trimmed,
        sets: [newSet()],
        lastPerformedOn: null,
        lastTopSet: null,
        targetRestSeconds: 0,
      },
    ]);
    setQuery("");
  }

  function removeExercise(id: string) {
    const exercise = exercises.find((item) => item.id === id);
    if (exercise?.sets.some((set) => set.id === restState.anchorSetId)) restApi.stop();
    setExercises((current) => current.filter((item) => item.id !== id));
    if (restTargetFor === id) setRestTargetFor(null);
  }

  function requestPlan() {
    setPlanError(null);
    startPlanning(async () => {
      const result = await suggestTrainingAction();
      if (!result.ok) {
        setPlan(null);
        setPlanError(result.error);
        return;
      }
      setPlan(result.data);
    });
  }

  /**
   * Turn a suggested session into editable draft rows.
   *
   * Reps come from the top of the target range ("6-8" → 8) and the weight from
   * that same rep count, so the two boxes always describe one coherent set. A
   * movement with no logged history gets a blank weight rather than a guess —
   * `load` is null in that case and there is nothing honest to prefill.
   *
   * Every prefilled weight is marked `suggested`, which renders it dim and
   * clears on first edit. Nothing here is a claim that a set was performed.
   */
  function applyPlan(suggestion: LoadedTrainingSuggestion) {
    setExercises((current) => [
      ...current,
      ...suggestion.exercises
        .filter(
          (exercise) =>
            !current.some((e) => e.name.toLowerCase() === exercise.name.toLowerCase()),
        )
        .map((exercise) => {
          const targetReps = repsFromTarget(exercise.reps);
          const weight = exercise.load ? String(exercise.load.weightKg) : "";
          return {
            id: uid(),
            name: exercise.name,
            lastPerformedOn: null,
            lastTopSet: null,
            targetRestSeconds: 0,
            sets: Array.from({ length: Math.max(1, exercise.sets) }, () => ({
              id: uid(),
              reps: targetReps > 0 ? String(targetReps) : "",
              weight,
              rest: "",
              restAuto: false,
              doneAt: null,
              carried: false,
              suggested: weight !== "",
            })),
          };
        }),
    ]);
    if (!name.trim()) setName(suggestion.focus);
    setPlan(null);
  }

  /**
   * Start from a template without leaving the page.
   *
   * A router.push to `?template=` would remount this component, reset the
   * session clock held in `startedAt` and pop the beforeunload dialog on the way
   * out — so the prefill is fetched and merged in place instead, the same shape
   * as applyPlan above.
   */
  function applyTemplate(id: string) {
    startApplying(async () => {
      const result = await getTemplatePrefill(id);
      if (!result.ok) {
        toast.error(tpl("startFailed"), result.error);
        return;
      }
      // ActionResult types `data` as optional, so this is a type guard rather
      // than a real branch — an ok result always carries the prefill.
      const data = result.data;
      if (!data) return;
      setExercises((current) => [...current, ...draftFromPrefill(data)]);
      setTemplateId(data.templateId);
      setTemplateNote(data.notes);
      setName((current) => current.trim() || data.templateName);
    });
  }

  function addSet(exerciseId: string) {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? { ...exercise, sets: [...exercise.sets, newSet(exercise.sets.at(-1))] }
          : exercise,
      ),
    );
  }

  /**
   * The set number is the completion control.
   *
   * Completing stamps the wall clock, banks the real gap into the previously
   * completed set of *this* exercise, opens the next row and starts the
   * countdown. Un-completing walks all of that back, because a stamp that no
   * longer exists cannot have measured anything.
   */
  function toggleSetComplete(exerciseId: string, setId: string) {
    const exercise = exercises.find((item) => item.id === exerciseId);
    const target = exercise?.sets.find((set) => set.id === setId);
    if (!exercise || !target) return;

    if (target.doneAt !== null) {
      const stamp = target.doneAt;
      const previous = lastCompleted(exercise.sets, stamp);
      setExercises((current) =>
        current.map((item) => {
          if (item.id !== exerciseId) return item;
          return {
            ...item,
            sets: item.sets.map((set) => {
              if (set.id === setId) {
                return set.restAuto
                  ? { ...set, doneAt: null, rest: "", restAuto: false }
                  : { ...set, doneAt: null };
              }
              if (previous && set.id === previous.id && set.restAuto) {
                return { ...set, rest: "", restAuto: false };
              }
              return set;
            }),
          };
        }),
      );
      if (restState.anchorSetId === setId) restApi.stop();
      return;
    }

    // Synchronously inside the click, before any await: an AudioContext only
    // resumes inside a live user gesture, and an effect or a promise
    // continuation has already spent it.
    restApi.unlockAudio();

    const doneAt = Date.now();
    const previous = lastCompleted(exercise.sets, doneAt);
    const gap =
      previous?.doneAt != null ? Math.max(0, Math.round((doneAt - previous.doneAt) / 1000)) : 0;
    const isLastRow = exercise.sets.at(-1)?.id === setId;

    setExercises((current) =>
      current.map((item) => {
        if (item.id !== exerciseId) return item;
        const sets = item.sets.map((set) => {
          if (set.id === setId) return { ...set, doneAt };
          // Only into an empty cell — a rest the lifter typed always wins.
          if (previous && set.id === previous.id && set.rest === "" && gap > 0) {
            return { ...set, rest: String(gap), restAuto: true };
          }
          return set;
        });
        return { ...item, sets: isLastRow ? [...sets, newSet(sets.at(-1))] : sets };
      }),
    );

    restApi.start(setId, targetFor(exercise), doneAt);
  }

  function updateSet(exerciseId: string, setId: string, patch: Partial<DraftSet>) {
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? {
              ...exercise,
              sets: exercise.sets.map((set) =>
                set.id === setId
                  ? {
                      ...set,
                      ...patch,
                      // Touching a box makes it today's number, not a memory
                      // and not a proposal.
                      carried: false,
                      suggested: false,
                      // A typed rest stops being a measurement, so finish()
                      // stops deriving it from the timestamps.
                      restAuto: patch.rest === undefined ? set.restAuto : false,
                    }
                  : set,
              ),
            }
          : exercise,
      ),
    );
  }

  function removeSet(exerciseId: string, setId: string) {
    if (restState.anchorSetId === setId) restApi.stop();
    setExercises((current) =>
      current.map((exercise) =>
        exercise.id === exerciseId
          ? { ...exercise, sets: exercise.sets.filter((set) => set.id !== setId) }
          : exercise,
      ),
    );
  }

  /** Applies a new rest default instantly, then persists it in the background. */
  function saveTarget(exerciseId: string, seconds: number) {
    const exercise = exercises.find((item) => item.id === exerciseId);
    if (!exercise) return;

    setTargets((current) => ({ ...current, [normalizeExerciseKey(exercise.name)]: seconds }));
    // An explicit choice outranks the template's hint, which otherwise sits
    // above the saved default on resolveRestTarget's ladder for this session.
    setExercises((current) =>
      current.map((item) => (item.id === exerciseId ? { ...item, targetRestSeconds: 0 } : item)),
    );
    if (restingExercise?.id === exerciseId) restApi.setTarget(seconds);

    startRestSaving(async () => {
      const result = await saveRestTarget(exercise.name, seconds);
      // A failed persist must not interrupt the session — the target is already
      // live for today either way.
      if (!result.ok) toast.error(tw("restTargetFailed"), result.error);
    });
  }

  /** The current drafts as a template blueprint, for the editor to refine. */
  function templateDraftFromSession(): TemplateDraft {
    return {
      name: name.trim() || "Workout",
      notes: null,
      exercises: exercises
        .filter((exercise) => exercise.name.trim())
        .map((exercise) => {
          const scored = exercise.sets.filter(
            (set) => (Number(set.reps) || 0) > 0 || (Number(set.weight) || 0) > 0,
          );
          const heaviest = scored.reduce(
            (max, set) => Math.max(max, Number(set.weight) || 0),
            0,
          );
          return {
            name: exercise.name.trim(),
            targetSets: Math.max(1, scored.length),
            // A blueprint that says "0 reps" is not a blueprint; fall back to
            // the same default the editor uses for a fresh row.
            targetReps: modalReps(scored) || 8,
            targetRestSeconds: targetFor(exercise),
            // The seed load only matters before any history exists; real sets
            // always win over it, so the heaviest is the useful starting point.
            targetWeightKg: heaviest > 0 ? heaviest : null,
          };
        }),
    };
  }

  function handleSaveTemplate(draft: TemplateDraft) {
    startSavingTemplate(async () => {
      // The draft exists nowhere but this browser, so this path legitimately
      // sends client values — saveWorkoutTemplate re-validates and clamps all
      // of them server-side.
      const result = await saveWorkoutTemplate(draft);
      if (!result.ok) {
        setTemplateErrors(result.fieldErrors);
        toast.error(tpl("saveFailedTitle"), result.error);
        return;
      }
      setTemplateErrors(undefined);
      setTemplateEditorOpen(false);
      // This session becomes the template's first run, which is what makes
      // "last used" honest the moment it is saved.
      setTemplateId(result.data ?? null);
      toast.success(tpl("templateSaved"), tpl("startFromItBody"));
    });
  }

  function finish() {
    startTransition(async () => {
      const result = await createSession({
        name: name.trim() || "Workout",
        performedOn: today,
        durationSeconds: Math.floor((Date.now() - startedAt.current) / 1000),
        notes: notes.trim() || null,
        templateId,
        exercises: exercises.map((exercise) => ({
          name: exercise.name,
          sets: exercise.sets.map((set, index) => ({
            reps: Number(set.reps) || 0,
            weightKg: Number(set.weight) || 0,
            restSeconds: recordedRest(set, exercise.sets[index + 1]),
          })),
        })),
      });

      // Success redirects to the new session; only failures return.
      if (result && !result.ok) toast.error(tw("saveWorkoutFailed"), result.error);
    });
  }

  const resting = restingExercise !== null;

  return (
    <div className={cn("space-y-5 lg:pb-8", resting ? "pb-48" : "pb-32")}>
      {/* Session header */}
      <div className="sf-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="sf-eyebrow">{tw("sessionInProgress")}</p>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={tw("nameThisSession")}
              aria-label={tw("sessionNameAria")}
              list="session-templates"
              className="mt-2 w-full bg-transparent font-display text-[26px] font-semibold tracking-[-0.035em] text-fg placeholder:text-fg-faint focus:outline-none sm:text-[30px]"
            />
            <datalist id="session-templates">
              {SESSION_TEMPLATES.map((template) => (
                <option key={template} value={template} />
              ))}
            </datalist>
            {templateNote && (
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">{templateNote}</p>
            )}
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
          const restTarget = targetFor(exercise);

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
                    {tw("setCount", { count: exercise.sets.length })} ·{" "}
                    {formatNumber(exerciseVolume)} kg volume
                  </p>
                  {exercise.lastPerformedOn && exercise.lastTopSet && (
                    <p className="sf-tabular mt-0.5 font-mono text-[11px] text-fg-faint">
                      {tw("lastPerformed", { date: formatDayTick(exercise.lastPerformedOn, locale) })} ·{" "}
                      {exercise.lastTopSet}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setRestTargetFor(exercise.id)}
                  aria-label={tw("restTargetAria", { exercise: exercise.name, duration: formatDuration(restTarget) })}
                  className="sf-tabular flex shrink-0 items-center gap-1 rounded-lg border border-line bg-ink-850 px-2 py-1.5 font-mono text-[11px] text-fg-muted transition-colors hover:border-volt/40 hover:text-fg"
                >
                  <Timer className="size-3" aria-hidden="true" />
                  {formatDuration(restTarget)}
                </button>
                <button
                  type="button"
                  onClick={() => removeExercise(exercise.id)}
                  aria-label={tw("removeExerciseAria", { exercise: exercise.name })}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              <div className="px-4 py-3 sm:px-5">
                <div className="grid grid-cols-[1.75rem_1fr_1fr_1fr_2rem] items-center gap-2 pb-2">
                  <span className="sf-eyebrow">#</span>
                  <span className="sf-eyebrow">kg</span>
                  <span className="sf-eyebrow">{tw("reps")}</span>
                  <span className="sf-eyebrow">{tw("restSeconds")}</span>
                  <span className="sr-only">{tw("removeSetShort")}</span>
                </div>

                <div className="space-y-1.5">
                  {exercise.sets.map((set, index) => {
                    const done = set.doneAt !== null;
                    return (
                      <div
                        key={set.id}
                        className={cn(
                          "-ml-2 grid grid-cols-[1.75rem_1fr_1fr_1fr_2rem] items-center gap-2 rounded-r-lg border-l-2 pl-1.5 transition-colors",
                          done ? "border-volt/60 bg-volt/[0.04]" : "border-transparent",
                        )}
                      >
                        {/* The number is the completion control: same column, no
                            new cell, nothing else on the row to crowd. */}
                        <button
                          type="button"
                          onClick={() => toggleSetComplete(exercise.id, set.id)}
                          aria-pressed={done}
                          aria-label={
                            done ? tw("markIncomplete", { n: index + 1 }) : tw("markComplete", { n: index + 1 })
                          }
                          className={cn(
                            "sf-tabular grid size-7 place-items-center rounded-full border font-mono text-[11.5px] transition-colors",
                            done
                              ? "border-volt/60 bg-volt/15 text-volt"
                              : "border-line-strong text-fg-faint hover:border-volt/50 hover:text-fg",
                          )}
                        >
                          {done ? (
                            <Check className="size-3.5" aria-hidden="true" strokeWidth={3} />
                          ) : (
                            index + 1
                          )}
                        </button>
                        <SetInput
                          value={set.weight}
                          onChange={(value) => updateSet(exercise.id, set.id, { weight: value })}
                          placeholder="0"
                          label={tw("setWeightAria", { n: index + 1 })}
                          step="0.5"
                          carried={set.carried}
                          suggested={set.suggested}
                        />
                        <SetInput
                          value={set.reps}
                          onChange={(value) => updateSet(exercise.id, set.id, { reps: value })}
                          placeholder="0"
                          label={tw("setRepsAria", { n: index + 1 })}
                          carried={set.carried}
                        />
                        <SetInput
                          value={set.rest}
                          onChange={(value) => updateSet(exercise.id, set.id, { rest: value })}
                          placeholder="—"
                          label={tw("setRestAria", { n: index + 1 })}
                          muted
                        />
                        <button
                          type="button"
                          onClick={() => removeSet(exercise.id, set.id)}
                          aria-label={tw("removeSetAria", { n: index + 1 })}
                          disabled={exercise.sets.length === 1}
                          className="grid size-8 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical disabled:pointer-events-none disabled:opacity-25"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => addSet(exercise.id)}
                  className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-[12.5px] font-medium text-fg-muted transition-colors hover:border-volt/40 hover:bg-volt/[0.05] hover:text-fg"
                >
                  <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
                  {tw("addSet")}
                </button>
              </div>
            </motion.section>
          );
        })}
      </AnimatePresence>

      {/* Exercise picker */}
      <div className="sf-card p-5 sm:p-6">
        {exercises.length === 0 && templates.length > 0 && (
          <div className="mb-5 border-b border-line pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="sf-eyebrow">{tw("startFromTemplate")}</p>
              <ButtonLink
                href="/workouts/templates"
                variant="ghost"
                size="sm"
                icon={<ClipboardList className="size-3.5" aria-hidden="true" />}
              >
                {tw("manage")}
              </ButtonLink>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {templates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyTemplate(template.id)}
                  disabled={applying}
                  className="flex items-center gap-2 rounded-lg border border-line bg-ink-850 px-2.5 py-1.5 text-[12px] text-fg-muted transition-colors hover:border-volt/40 hover:bg-volt/[0.06] hover:text-fg disabled:opacity-45"
                >
                  {template.name}
                  <span className="sf-tabular font-mono text-[11px] text-fg-faint">
                    {template.exerciseCount}
                  </span>
                </button>
              ))}
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-fg-faint">
              {tw("prefillNote")}
            </p>
          </div>
        )}

        <p className="sf-eyebrow">{tw("addExercise")}</p>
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
            placeholder={tw("addExercisePlaceholder")}
            aria-label={tw("exerciseNameAria")}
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
            {tw("firstMovementBody")}
          </p>
        )}

        {aiEnabled && (
          <div className="mt-4 border-t border-line pt-4">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              loading={planning}
              onClick={requestPlan}
              icon={<Sparkles className="size-3.5" aria-hidden="true" />}
            >
              {plan ? tw("suggestAnother") : tw("suggestSession")}
            </Button>

            {planError && (
              <p className="mt-2 text-[12px] text-critical">{planError}</p>
            )}

            {plan && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-3 rounded-xl border border-line bg-ink-850 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-[14px] font-semibold tracking-tight text-fg">
                      {plan.focus}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-fg-muted">
                      {plan.rationale}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => applyPlan(plan)}>
                    {tw("addAll")}
                  </Button>
                </div>

                <ul className="mt-3 space-y-2.5 border-t border-line pt-3">
                  {plan.exercises.map((exercise) => (
                    <li key={exercise.name}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[12.5px] text-fg">{exercise.name}</span>
                        <span className="sf-tabular shrink-0 font-mono text-[11px] text-fg-faint">
                          {exercise.sets} × {exercise.reps}
                          {exercise.load && (
                            <span className="text-volt"> · {exercise.load.weightKg} kg</span>
                          )}
                        </span>
                      </div>

                      {/* Where the number came from, so it can be argued with.
                          A load with no provenance is just an instruction. */}
                      {exercise.load ? (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-fg-faint">
                          {tw("loadBasis", { pct: exercise.load.pctOfE1rm })}
                          {exercise.load.adjustPct !== 0 &&
                            ` · ${tw("loadAdjusted", {
                              pct: formatSignedPct(exercise.load.adjustPct),
                              reason: exercise.adjustReason || tw("loadAdjustedNoReason"),
                            })}`}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-fg-faint">
                          {tw("loadUnknown")}
                        </p>
                      )}

                      {exercise.note && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-fg-muted">
                          {exercise.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>

                <p className="mt-3 text-[11.5px] leading-relaxed text-fg-faint">
            {tw("suggestionNote")}
          </p>
              </motion.div>
            )}
          </div>
        )}
      </div>

      {/* Notes */}
      <div className="sf-card p-5 sm:p-6">
        <label htmlFor="session-notes" className="sf-eyebrow">
          {tw("sessionNotes")}
        </label>
        <textarea
          id="session-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          rows={3}
          placeholder={tw("notesPlaceholder")}
          className="mt-3 w-full resize-y rounded-xl border border-line bg-ink-850 px-3.5 py-3 text-[14px] leading-relaxed text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
        />
      </div>

      {/* Sticky action bar. The rest bar is a row INSIDE this wrapper, never a
          second fixed element and never inside a motion.section — framer's
          layout animation sets a transform, and a fixed child of a transformed
          ancestor positions against that ancestor and scrolls away exactly when
          the lifter is watching it. */}
      <div
        className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-ink-950/92 px-4 py-3 backdrop-blur-xl lg:bottom-0 lg:start-[248px] lg:px-10"
        style={{ paddingBottom: "calc(0.75rem + var(--sf-safe-bottom))" }}
      >
        {restingExercise && (
          <RestTimerBar
            exerciseName={restingExercise.name}
            targetSeconds={restState.targetSeconds}
            remainingSeconds={restState.remainingSeconds}
            phase={restState.phase}
            muted={restState.muted}
            onAdjust={restApi.adjust}
            onSkip={restApi.stop}
            onToggleMute={restApi.toggleMute}
            onEditTarget={() => setRestTargetFor(restingExercise.id)}
          />
        )}

        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="hidden items-center gap-5 sm:flex">
            <Metric label={tw("setsLabel")} value={String(totals.sets)} />
            <Metric label={tw("volume")} value={`${formatNumber(totals.volume)} kg`} />
          </div>

          <div className="flex flex-1 items-center gap-3 sm:hidden">
            <span className="sf-tabular font-mono text-[15px] font-medium text-fg">
              {formatDuration(elapsed)}
            </span>
            <span className="sf-tabular font-mono text-[12px] text-fg-faint">
              {tw("setCount", { count: totals.sets })} · {formatNumber(totals.volume)} kg
            </span>
          </div>

          <div className="ml-auto flex gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setTemplateErrors(undefined);
                setTemplateEditorOpen(true);
              }}
              disabled={totals.sets === 0 || pending}
              aria-label={tw("saveThisAsTemplate")}
              icon={<Bookmark className="size-4" aria-hidden="true" />}
              className="px-3 sm:px-5"
            >
              <span className="hidden sm:inline">{tw("saveAsTemplate")}</span>
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={pending}>
              {tw("discard")}
            </Button>
            <Button
              onClick={finish}
              loading={pending}
              disabled={totals.sets === 0}
              icon={<Check className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              {tw("finishSession")}
            </Button>
          </div>
        </div>
      </div>

      {dialogExercise && (
        <RestTargetDialog
          open
          onClose={() => setRestTargetFor(null)}
          exerciseName={dialogExercise.name}
          targetSeconds={targetFor(dialogExercise)}
          onSave={(seconds) => saveTarget(dialogExercise.id, seconds)}
        />
      )}

      <TemplateEditorDialog
        open={templateEditorOpen}
        onClose={() => setTemplateEditorOpen(false)}
        onSubmit={handleSaveTemplate}
        pending={savingTemplate}
        fieldErrors={templateErrors}
        initial={templateEditorOpen ? templateDraftFromSession() : null}
        knownExercises={knownExercises}
        title={tw("saveAsTemplate")}
      />

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => router.push("/workouts")}
        title={tw("discardTitle")}
        description={tw("discardBody")}
        confirmLabel={tw("discard")}
      />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="sf-eyebrow">{label}</p>
      <p className="sf-tabular mt-1 font-mono text-[13.5px] font-medium text-fg">{value}</p>
    </div>
  );
}
