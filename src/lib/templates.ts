import { normalizeExerciseKey } from "@/lib/exercise-key";
import type {
  LastPerformance,
  LastSetPerformance,
  PrefillExercise,
  PrefillSet,
  TemplatePrefill,
  TemplateWithExercises,
  WorkoutTemplateExercise,
} from "@/lib/types";

/**
 * Pure derivations over workout templates — the `aggregate.ts` sibling.
 *
 * Deliberately no `server-only` import: the new-session page builds the prefill
 * on the server, the live session rebuilds it on the client when you apply a
 * template in place, and both must run the same code or the two paths drift.
 *
 * The prefill is the whole point of templates. A template stores intent (sets,
 * reps, rest, an optional seed load); history stores what you actually lifted.
 * This module merges them per set index, so 100/100/105/105 comes back as a
 * pyramid instead of collapsing to a single number.
 */

/** The DB allows 1..20; clamping here stops a corrupt row rendering 10,000 rows. */
const MIN_SETS = 1;
const MAX_SETS = 20;

/**
 * PostgREST returns `numeric` columns as strings. These values are typed
 * `number`, but they arrive through a query layer and a server-action
 * serialisation boundary, so re-coercing is a one-line insurance policy against
 * `Number(set.weight) || 0` in finish() silently recording a 0.
 */
function finiteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Target sets for one exercise, clamped into the range the DB accepts. */
function exerciseSetCount(exercise: WorkoutTemplateExercise): number {
  const raw = finiteNumber(exercise.target_sets) ?? MIN_SETS;
  return Math.min(MAX_SETS, Math.max(MIN_SETS, Math.round(raw)));
}

/** Total sets a template prescribes — the "M sets" in "3 exercises · 12 sets". */
export function templateTargetSetCount(template: TemplateWithExercises): number {
  return (template.workout_template_exercises ?? []).reduce(
    (total, exercise) => total + exerciseSetCount(exercise),
    0,
  );
}

/**
 * The set to carry from, for row `index`.
 *
 * When the template asks for more sets than were last performed, the final
 * performed set repeats — the same forward-carry `newSet(previous)` already does
 * when you add a fifth set by hand mid-session.
 */
function sourceSetFor(
  performed: readonly LastSetPerformance[],
  index: number,
): LastSetPerformance | null {
  if (performed.length === 0) return null;
  return performed[Math.min(index, performed.length - 1)] ?? null;
}

function prefillExercise(
  exercise: WorkoutTemplateExercise,
  history: Map<string, LastPerformance>,
): PrefillExercise {
  const last = history.get(normalizeExerciseKey(exercise.name)) ?? null;
  const performed = last?.sets ?? [];

  const seedWeightKg = finiteNumber(exercise.target_weight_kg);
  const targetRepsRaw = finiteNumber(exercise.target_reps) ?? 0;
  const targetReps = targetRepsRaw > 0 ? Math.round(targetRepsRaw) : 0;
  // 0 is a legal `target_reps`, but a box reading "0" is a claim; blank is the
  // honest fallback, matching what the AI suggestion path already leaves.
  const seedReps = targetReps > 0 ? targetReps : null;

  const sets: PrefillSet[] = Array.from({ length: exerciseSetCount(exercise) }, (_, index) => {
    const source = sourceSetFor(performed, index);
    const weightKg = source === null ? null : finiteNumber(source.weightKg);
    const reps = source === null ? null : finiteNumber(source.reps);

    // `carried` is true only for a value that came out of workout_sets — it is
    // what makes the live screen render it muted, so it must never cover the
    // template's own seed numbers.
    if (source !== null && (weightKg !== null || reps !== null)) {
      return { weightKg, reps, carried: true };
    }

    return { weightKg: seedWeightKg, reps: seedReps, carried: false };
  });

  return {
    name: exercise.name,
    targetReps,
    // A hint and a countdown target. resolveRestTarget() consumes it; it is
    // never written into a DraftSet, because a prefilled rest string would
    // permanently disable the live screen's rest measurement for that set.
    targetRestSeconds: Math.max(0, Math.round(finiteNumber(exercise.target_rest_seconds) ?? 0)),
    // Only claim a "Last 8 Jul · 105 kg × 8" line when at least one box is
    // actually carrying that memory, so the label and the muted values can
    // never disagree.
    lastPerformedOn: sets.some((set) => set.carried) ? (last?.performedOn ?? null) : null,
    sets,
  };
}

/**
 * Merge a template with the user's real history into ready-to-render rows.
 *
 * `history` is keyed by normalizeExerciseKey(name) and is NOT scoped to this
 * template: the last time you benched is the last time you benched, whichever
 * session it happened in. That is what keeps the prefill correct after an
 * ad-hoc workout.
 *
 * Fallback ladder per row: performed set at that index → last performed set →
 * the template's seed weight / target reps → blank.
 */
export function buildTemplatePrefill(
  template: TemplateWithExercises,
  history: Map<string, LastPerformance>,
): TemplatePrefill {
  // Sorted here as well as in queries.ts: this is the single function that
  // decides exercise order in a session, and an unordered PostgREST embed
  // reshuffles between page loads rather than failing loudly.
  const exercises = [...(template.workout_template_exercises ?? [])].sort(
    (a, b) =>
      (finiteNumber(a.position) ?? 0) - (finiteNumber(b.position) ?? 0) ||
      a.created_at.localeCompare(b.created_at),
  );

  return {
    templateId: template.id,
    templateName: template.name,
    notes: template.notes,
    exercises: exercises.map((exercise) => prefillExercise(exercise, history)),
  };
}
