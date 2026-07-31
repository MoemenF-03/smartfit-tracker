"use server";

import { redirect } from "next/navigation";

import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { normalizeExerciseKey } from "@/lib/exercise-key";
import { clampRestTarget } from "@/lib/rest";
import { revalidateWorkouts } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

export interface SetPayload {
  reps: number;
  weightKg: number;
  restSeconds: number;
}

export interface ExercisePayload {
  name: string;
  sets: SetPayload[];
}

export interface SessionPayload {
  name: string;
  performedOn: string;
  durationSeconds: number;
  notes: string | null;
  /** The template this session was started from, or null for an ad-hoc one. */
  templateId: string | null;
  exercises: ExercisePayload[];
}

/**
 * Saves a whole session in one go: header, exercises, then sets.
 *
 * The live screen keeps everything client-side until Finish, so a session in
 * progress never leaves half-written rows behind. If a child insert fails the
 * parent session is removed again — a workout with no sets is worse than none.
 */
export async function createSession(payload: SessionPayload): Promise<ActionResult<string>> {
  const name = payload.name.trim() || "Workout";

  if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.performedOn)) {
    return { ok: false, error: "That date isn't valid." };
  }

  const exercises = payload.exercises
    .map((exercise) => ({
      name: exercise.name.trim(),
      sets: exercise.sets.filter((set) => set.reps > 0 || set.weightKg > 0),
    }))
    .filter((exercise) => exercise.name.length > 0 && exercise.sets.length > 0);

  if (exercises.length === 0) {
    return {
      ok: false,
      error: "Add at least one exercise with a completed set before finishing.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session expired. Sign in again." };

  // (a) Resolve the template link. The FK does not enforce ownership — foreign
  // key lookups bypass RLS — so this re-select through the RLS-scoped client is
  // the only thing stopping a hand-crafted call attaching someone else's
  // template id. A stale or foreign id comes back empty and is stored as null:
  // a broken link must never cost the user the workout they just finished.
  let templateId: string | null = null;
  if (payload.templateId) {
    const { data: template } = await supabase
      .from("workout_templates")
      .select("id")
      .eq("id", payload.templateId)
      .maybeSingle();
    templateId = (template as { id: string } | null)?.id ?? null;
  }

  const { data: session, error: sessionError } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      name,
      performed_on: payload.performedOn,
      duration_seconds: Math.max(0, Math.round(payload.durationSeconds)),
      notes: payload.notes?.trim() || null,
      // (b)
      template_id: templateId,
    })
    .select("id")
    .single();

  if (sessionError || !session) {
    return { ok: false, error: `Could not save the workout: ${sessionError?.message ?? "unknown error"}` };
  }

  const { data: insertedExercises, error: exerciseError } = await supabase
    .from("workout_exercises")
    .insert(
      exercises.map((exercise, index) => ({
        session_id: session.id,
        user_id: user.id,
        name: exercise.name,
        position: index,
      })),
    )
    .select("id, position");

  if (exerciseError || !insertedExercises) {
    await supabase.from("workout_sessions").delete().eq("id", session.id);
    return { ok: false, error: `Could not save the exercises: ${exerciseError?.message ?? "unknown error"}` };
  }

  const byPosition = new Map(insertedExercises.map((row) => [row.position, row.id]));
  const setRows = exercises.flatMap((exercise, index) => {
    const exerciseId = byPosition.get(index);
    if (!exerciseId) return [];
    return exercise.sets.map((set, setIndex) => ({
      exercise_id: exerciseId,
      user_id: user.id,
      set_number: setIndex + 1,
      reps: Math.max(0, Math.round(set.reps)),
      weight_kg: Math.max(0, set.weightKg),
      rest_seconds: Math.max(0, Math.round(set.restSeconds)),
    }));
  });

  const { error: setsError } = await supabase.from("workout_sets").insert(setRows);

  if (setsError) {
    await supabase.from("workout_sessions").delete().eq("id", session.id);
    return { ok: false, error: `Could not save the sets: ${setsError.message}` };
  }

  // (c) Usage counter, fire-and-forget. It runs here because redirect() below
  // throws, and its error is deliberately swallowed: routing it into the error
  // path above would hit the session cleanup delete and destroy a finished
  // workout over a counter. The date is the viewer's today, never
  // payload.performedOn (client-sent) and never new Date() (the server is UTC).
  if (templateId) {
    const { error: usageError } = await supabase.rpc("bump_template_usage", {
      p_template_id: templateId,
      p_used_on: await getToday(),
    });
    if (usageError) {
      console.error("Could not bump template usage:", usageError.message);
    }
  }

  revalidateWorkouts();
  redirect(`/workouts/${session.id}`);
}

/**
 * Saves the user's default rest for one exercise name.
 *
 * Unlike createSession/deleteSession above — which authenticate with a bare
 * getUser() and are left that way because switching them would redirect a
 * half-onboarded user instead of returning an error the live screen can toast —
 * every new action calls requireOnboardedProfile(), first and outside any
 * try/catch, because it redirects by throwing NEXT_REDIRECT and a catch would
 * swallow that.
 *
 * Deliberately does not revalidate: the (app) layout is force-dynamic, so
 * /workouts/new re-reads targets on every visit anyway, and revalidating would
 * bust the dashboard and analytics caches for nothing.
 */
export async function saveRestTarget(
  exerciseName: string,
  targetSeconds: number,
): Promise<ActionResult> {
  const { user } = await requireOnboardedProfile();

  const name = exerciseName.trim().slice(0, 80);
  if (!name) return { ok: false, error: "Name that exercise before setting a rest target." };

  if (!Number.isFinite(targetSeconds)) {
    return { ok: false, error: "That rest target isn't a number." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("rest_targets").upsert(
    {
      user_id: user.id,
      // Recomputed here, never accepted from the client: a client-sent key
      // would silently desync this row from every lookup that reads it.
      exercise_key: normalizeExerciseKey(name),
      exercise_name: name,
      target_seconds: clampRestTarget(targetSeconds),
    },
    { onConflict: "user_id,exercise_key" },
  );

  if (error) return { ok: false, error: `Could not save the rest target: ${error.message}` };

  return { ok: true };
}

export async function deleteSession(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  // Exercises and sets cascade from the session row.
  const { error } = await supabase.from("workout_sessions").delete().eq("id", id);

  if (error) return { ok: false, error: `Could not delete the workout: ${error.message}` };

  revalidateWorkouts();
  return { ok: true };
}
