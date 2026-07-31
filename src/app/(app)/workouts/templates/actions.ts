"use server";

import { requireOnboardedProfile } from "@/lib/auth";
import { normalizeExerciseKey } from "@/lib/exercise-key";
import {
  getLastPerformanceByExercise,
  getRestTargets,
  getSessionById,
  getWorkoutTemplateById,
} from "@/lib/queries";
import { revalidateWorkoutTemplates } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import { buildTemplatePrefill } from "@/lib/templates";
import type { ActionResult, TemplatePrefill, WorkoutSet } from "@/lib/types";
import { hasErrors, type FieldErrors } from "@/lib/validation";

/**
 * Template mutations, kept out of workouts/actions.ts so the two files can
 * evolve without fighting over createSession.
 *
 * Every export opens with requireOnboardedProfile(), first and outside any
 * try/catch: it redirects by throwing NEXT_REDIRECT, and a catch would swallow
 * that and hand a half-onboarded user a generic error instead of the wizard.
 * Every id that arrives from a client is re-read through the RLS-scoped client
 * before it is used, because `.eq('id', clientId)` alone tells you nothing about
 * who owns the row.
 */

// Mirrors the CHECK constraints on workout_templates / workout_template_exercises.
const MAX_NAME = 60;
const MAX_EXERCISE_NAME = 80;
const MAX_NOTES = 500;
const MIN_SETS = 1;
const MAX_SETS = 20;
const MAX_REPS = 100;
const MAX_REST_SECONDS = 1800;
const MAX_WEIGHT_KG = 1000;

/**
 * A template with no exercises is unusable and one with fifty is a data-entry
 * accident. The DB does not cap it, so the write path does.
 */
const MAX_EXERCISES = 30;

/** Unique violation on workout_templates_user_name_key. */
const DUPLICATE_KEY = "23505";
const DUPLICATE_NAME_MESSAGE = "You already have a template with that name.";

export interface WorkoutTemplateExerciseDraft {
  name: string;
  targetSets: number;
  targetReps: number;
  targetRestSeconds: number;
  /** Seed load for the first run. Null means "no seed", which renders blank. */
  targetWeightKg: number | null;
}

/** Plain and serialisable — it crosses the client → server action boundary. */
export interface WorkoutTemplatePayload {
  /** Absent when creating. Present ids are re-selected before they are trusted. */
  id?: string;
  name: string;
  notes: string | null;
  exercises: WorkoutTemplateExerciseDraft[];
}

interface TemplateExerciseRow {
  template_id: string;
  user_id: string;
  name: string;
  position: number;
  target_sets: number;
  target_reps: number;
  target_rest_seconds: number;
  target_weight_kg: number | null;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * A seed weight of 0 and no seed weight are the same statement, and null is the
 * one that renders as an honest blank box rather than a claim of zero.
 */
function seedWeight(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(MAX_WEIGHT_KG, Math.round(value * 100) / 100);
}

/**
 * The key the unique index uses: `lower(btrim(name))`. Deliberately NOT
 * normalizeExerciseKey — that collapses internal whitespace, which the index
 * does not, so using it here would treat two names Postgres considers distinct
 * as a collision.
 */
function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

function isDuplicateName(error: { code?: string } | null): boolean {
  return error?.code === DUPLICATE_KEY;
}

interface ValidatedTemplate {
  name: string;
  notes: string | null;
  exercises: WorkoutTemplateExerciseDraft[];
}

/**
 * Hand-rolled because the lib/validation helpers read FormData and this arrives
 * as a plain object; the FieldErrors + hasErrors contract is the same one every
 * other action returns, so the dialogs render it without a special case.
 *
 * Numbers are clamped rather than rejected — a slider that lands on 21 sets is
 * not worth a form error — but anything the user typed as text is reported, so
 * a blank name never silently becomes "Untitled".
 */
function validateTemplate(payload: WorkoutTemplatePayload): {
  values: ValidatedTemplate;
  errors: FieldErrors;
} {
  const errors: FieldErrors = {};

  const name = payload.name.trim();
  if (!name) {
    errors.name = "Give the template a name.";
  } else if (name.length > MAX_NAME) {
    errors.name = `Template name must be ${MAX_NAME} characters or fewer.`;
  }

  const notesRaw = payload.notes?.trim() ?? "";
  const notes = notesRaw ? notesRaw.slice(0, MAX_NOTES) : null;

  const exercises: WorkoutTemplateExerciseDraft[] = [];
  for (const exercise of payload.exercises ?? []) {
    const exerciseName = exercise.name.trim();
    if (!exerciseName) continue; // A blank row is an unfinished one, not an error.
    exercises.push({
      name: exerciseName.slice(0, MAX_EXERCISE_NAME),
      targetSets: clampInt(exercise.targetSets, MIN_SETS, MAX_SETS, 3),
      targetReps: clampInt(exercise.targetReps, 0, MAX_REPS, 8),
      targetRestSeconds: clampInt(exercise.targetRestSeconds, 0, MAX_REST_SECONDS, 90),
      targetWeightKg: seedWeight(exercise.targetWeightKg),
    });
  }

  if (exercises.length === 0) {
    errors.exercises = "Add at least one exercise.";
  } else if (exercises.length > MAX_EXERCISES) {
    errors.exercises = `A template can hold up to ${MAX_EXERCISES} exercises.`;
  }

  return { values: { name, notes, exercises }, errors };
}

function toExerciseRows(
  templateId: string,
  userId: string,
  exercises: readonly WorkoutTemplateExerciseDraft[],
): TemplateExerciseRow[] {
  return exercises.map((exercise, index) => ({
    template_id: templateId,
    // Denormalised onto the child exactly like workout_exercises.user_id: the
    // RLS with_check keys on it, so it must come from the re-authenticated user
    // and never from the payload.
    user_id: userId,
    name: exercise.name,
    position: index,
    target_sets: exercise.targetSets,
    target_reps: exercise.targetReps,
    target_rest_seconds: exercise.targetRestSeconds,
    target_weight_kg: exercise.targetWeightKg,
  }));
}

/**
 * Replaces a template's exercises wholesale.
 *
 * Insert-then-delete-the-old-ids, not delete-then-insert. supabase-js has no
 * transactions, and deleting first means a failed insert leaves the user with a
 * template that has no exercises — their blueprint, gone, with nothing to
 * restore it from. This ordering costs a momentary double set of rows and
 * risks nothing.
 */
async function replaceExercises(
  templateId: string,
  userId: string,
  exercises: readonly WorkoutTemplateExerciseDraft[],
): Promise<string | null> {
  const supabase = await createClient();

  const { data: existing, error: readError } = await supabase
    .from("workout_template_exercises")
    .select("id")
    .eq("template_id", templateId);

  if (readError) return readError.message;

  const { error: insertError } = await supabase
    .from("workout_template_exercises")
    .insert(toExerciseRows(templateId, userId, exercises));

  if (insertError) return insertError.message;

  const staleIds = ((existing ?? []) as { id: string }[]).map((row) => row.id);
  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase
      .from("workout_template_exercises")
      .delete()
      .in("id", staleIds);
    if (deleteError) return deleteError.message;
  }

  return null;
}

/**
 * Creates when `payload.id` is absent, otherwise updates that template.
 *
 * The live screen's "Save as template" path legitimately sends client-held
 * draft values — the draft exists nowhere else — which is exactly why every
 * field above is validated and clamped here rather than trusted.
 */
export async function saveWorkoutTemplate(
  payload: WorkoutTemplatePayload,
): Promise<ActionResult<string>> {
  const { user } = await requireOnboardedProfile();

  const { values, errors } = validateTemplate(payload);
  if (hasErrors(errors)) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: errors };
  }

  const supabase = await createClient();
  let templateId: string;
  let created = false;

  if (payload.id) {
    // RLS makes a foreign id come back empty, so this both authorises the edit
    // and lets a template deleted in another tab fail as copy rather than as a
    // silent no-op update.
    const { data: existing, error: readError } = await supabase
      .from("workout_templates")
      .select("id")
      .eq("id", payload.id)
      .maybeSingle();

    if (readError) {
      return { ok: false, error: `Could not load that template: ${readError.message}` };
    }
    if (!existing) return { ok: false, error: "That template no longer exists." };

    const { error: updateError } = await supabase
      .from("workout_templates")
      .update({ name: values.name, notes: values.notes })
      .eq("id", payload.id);

    if (updateError) {
      // Every other action in this codebase interpolates error.message straight
      // into user-facing copy. Doing that here would show the raw
      // "duplicate key value violates unique constraint" text.
      if (isDuplicateName(updateError)) {
        return {
          ok: false,
          error: "Check the highlighted fields.",
          fieldErrors: { name: DUPLICATE_NAME_MESSAGE },
        };
      }
      return { ok: false, error: `Could not save the template: ${updateError.message}` };
    }

    templateId = payload.id;
  } else {
    const { data: inserted, error: insertError } = await supabase
      .from("workout_templates")
      .insert({ user_id: user.id, name: values.name, notes: values.notes })
      .select("id")
      .single();

    if (insertError || !inserted) {
      if (isDuplicateName(insertError)) {
        return {
          ok: false,
          error: "Check the highlighted fields.",
          fieldErrors: { name: DUPLICATE_NAME_MESSAGE },
        };
      }
      return {
        ok: false,
        error: `Could not save the template: ${insertError?.message ?? "unknown error"}`,
      };
    }

    templateId = (inserted as { id: string }).id;
    created = true;
  }

  const childError = await replaceExercises(templateId, user.id, values.exercises);
  if (childError) {
    // Same compensating delete createSession uses: a template with no exercises
    // is worse than no template. Only for one we just created — an existing
    // template still has its previous exercises, which is why they are deleted
    // last rather than first.
    if (created) await supabase.from("workout_templates").delete().eq("id", templateId);
    return { ok: false, error: `Could not save the exercises: ${childError}` };
  }

  revalidateWorkoutTemplates();
  return { ok: true, data: templateId };
}

export async function deleteWorkoutTemplate(id: string): Promise<ActionResult> {
  await requireOnboardedProfile();

  const supabase = await createClient();
  // Exercises cascade from the template. Sessions do NOT — template_id is
  // `on delete set null`, so past workouts survive, which is what the delete
  // confirmation copy promises.
  const { error } = await supabase.from("workout_templates").delete().eq("id", id);

  if (error) return { ok: false, error: `Could not delete the template: ${error.message}` };

  revalidateWorkoutTemplates();
  return { ok: true };
}

/**
 * "Leg Day" → "Leg Day copy" → "Leg Day copy 2".
 *
 * The base is truncated to leave room for the suffix because the name column
 * caps at 60 characters and duplicating a long name must not fail on a CHECK.
 */
function copyNameFor(base: string, taken: Set<string>): string {
  let candidate = "";
  for (let attempt = 1; attempt <= 50; attempt++) {
    const suffix = attempt === 1 ? " copy" : ` copy ${attempt}`;
    candidate = `${base.slice(0, MAX_NAME - suffix.length).trim()}${suffix}`;
    if (!taken.has(nameKey(candidate))) return candidate;
  }
  // Fifty copies of one template is not a real scenario; let the unique index
  // have the last word rather than looping forever.
  return candidate;
}

export async function duplicateWorkoutTemplate(id: string): Promise<ActionResult<string>> {
  const { user } = await requireOnboardedProfile();

  // Re-read server-side rather than accepting the rendered card: the client's
  // copy may be stale, and the read is RLS-scoped so it also authorises the id.
  const source = await getWorkoutTemplateById(id);
  if (!source) return { ok: false, error: "That template no longer exists." };

  const supabase = await createClient();
  const { data: names } = await supabase.from("workout_templates").select("name");
  const taken = new Set(
    ((names ?? []) as { name: string }[]).map((row) => nameKey(row.name)),
  );

  const { data: inserted, error: insertError } = await supabase
    .from("workout_templates")
    .insert({
      // From the re-authenticated user, not source.user_id — the row is
      // RLS-scoped so they are the same value, and only one of them is a fact
      // this request established for itself.
      user_id: user.id,
      name: copyNameFor(source.name, taken),
      notes: source.notes,
      // use_count and last_used_on stay at their defaults: the copy has never
      // been trained, whatever the original has done.
    })
    .select("id")
    .single();

  if (insertError || !inserted) {
    if (isDuplicateName(insertError)) {
      return { ok: false, error: DUPLICATE_NAME_MESSAGE };
    }
    return {
      ok: false,
      error: `Could not duplicate the template: ${insertError?.message ?? "unknown error"}`,
    };
  }

  const templateId = (inserted as { id: string }).id;
  const childError = await replaceExercises(
    templateId,
    user.id,
    (source.workout_template_exercises ?? []).map((exercise) => ({
      name: exercise.name,
      targetSets: clampInt(exercise.target_sets, MIN_SETS, MAX_SETS, 3),
      targetReps: clampInt(exercise.target_reps, 0, MAX_REPS, 8),
      targetRestSeconds: clampInt(exercise.target_rest_seconds, 0, MAX_REST_SECONDS, 90),
      targetWeightKg: seedWeight(
        exercise.target_weight_kg === null ? null : Number(exercise.target_weight_kg),
      ),
    })),
  );

  if (childError) {
    await supabase.from("workout_templates").delete().eq("id", templateId);
    return { ok: false, error: `Could not duplicate the exercises: ${childError}` };
  }

  revalidateWorkoutTemplates();
  return { ok: true, data: templateId };
}

/** Most-repeated rep count across the sets; ties go to the earliest set. */
function modalReps(sets: readonly WorkoutSet[]): number {
  const counts = new Map<number, number>();
  let best = 0;
  let bestCount = 0;

  for (const set of sets) {
    // PostgREST returns numeric as a string; reps is an integer column but the
    // whole file coerces on principle rather than by column type.
    const reps = Math.max(0, Math.round(Number(set.reps) || 0));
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
 * Median of the rests that were actually measured, rounded to the nearest 5.
 * Zeros are excluded because they mean "never recorded", and the median rather
 * than the mean because one set where you stopped to talk to someone would drag
 * an average into fantasy.
 */
function medianRestSeconds(sets: readonly WorkoutSet[]): number | null {
  const measured = sets
    .map((set) => Number(set.rest_seconds))
    .filter((seconds) => Number.isFinite(seconds) && seconds > 0)
    .sort((a, b) => a - b);

  if (measured.length === 0) return null;

  const middle = Math.floor(measured.length / 2);
  const median =
    measured.length % 2 === 0
      ? ((measured[middle - 1] ?? 0) + (measured[middle] ?? 0)) / 2
      : (measured[middle] ?? 0);

  return clampInt(Math.round(median / 5) * 5, 0, MAX_REST_SECONDS, 90);
}

/**
 * Turns a finished session into a blueprint.
 *
 * Takes only the two scalars: handing the client's rendered session back to the
 * server would be exactly the untrusted round trip the house rules forbid, and
 * getSessionById is RLS-scoped so re-reading costs one query and closes it.
 *
 * Rest comes from the user's saved default when they have one — measured rest
 * under the completion flow is real wall-clock time and is routinely inflated
 * by a conversation — and only falls back to what was measured when they do not.
 */
export async function createTemplateFromSession(
  sessionId: string,
  name: string,
): Promise<ActionResult<string>> {
  await requireOnboardedProfile();

  const templateName = name.trim();
  if (!templateName) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: "Give the template a name." },
    };
  }
  if (templateName.length > MAX_NAME) {
    return {
      ok: false,
      error: "Check the highlighted fields.",
      fieldErrors: { name: `Template name must be ${MAX_NAME} characters or fewer.` },
    };
  }

  const [session, restTargets] = await Promise.all([
    getSessionById(sessionId),
    getRestTargets(),
  ]);
  if (!session) return { ok: false, error: "That workout no longer exists." };

  const exercises: WorkoutTemplateExerciseDraft[] = [];
  for (const exercise of session.workout_exercises ?? []) {
    // getSessionById already sorted these by set_number.
    const sets = exercise.workout_sets ?? [];
    if (sets.length === 0) continue;

    const heaviest = sets.reduce(
      (max, set) => Math.max(max, Number(set.weight_kg) || 0),
      0,
    );
    const saved = restTargets[normalizeExerciseKey(exercise.name)];

    exercises.push({
      name: exercise.name.slice(0, MAX_EXERCISE_NAME),
      targetSets: clampInt(sets.length, MIN_SETS, MAX_SETS, 3),
      targetReps: clampInt(modalReps(sets), 0, MAX_REPS, 8),
      targetRestSeconds:
        typeof saved === "number" && saved > 0
          ? clampInt(saved, 0, MAX_REST_SECONDS, 90)
          : (medianRestSeconds(sets) ?? 90),
      targetWeightKg: seedWeight(heaviest),
    });

    if (exercises.length === MAX_EXERCISES) break;
  }

  if (exercises.length === 0) {
    return { ok: false, error: "That workout has no sets to build a template from." };
  }

  return saveWorkoutTemplate({
    name: templateName,
    notes: null,
    exercises,
  });
}

/**
 * The in-place "start from this template" the live screen calls.
 *
 * Read-only, so it revalidates nothing. History is looked up by exercise name
 * and is not scoped to the template — the last time you benched is the last time
 * you benched, whichever session it happened in.
 */
export async function getTemplatePrefill(
  templateId: string,
): Promise<ActionResult<TemplatePrefill>> {
  await requireOnboardedProfile();

  const template = await getWorkoutTemplateById(templateId);
  if (!template) return { ok: false, error: "That template no longer exists." };

  const history = await getLastPerformanceByExercise(
    (template.workout_template_exercises ?? []).map((exercise) => exercise.name),
  );

  return { ok: true, data: buildTemplatePrefill(template, history) };
}
