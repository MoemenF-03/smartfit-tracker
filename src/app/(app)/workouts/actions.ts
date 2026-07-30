"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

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
  exercises: ExercisePayload[];
}

function revalidateWorkouts() {
  revalidatePath("/workouts");
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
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

  const { data: session, error: sessionError } = await supabase
    .from("workout_sessions")
    .insert({
      user_id: user.id,
      name,
      performed_on: payload.performedOn,
      duration_seconds: Math.max(0, Math.round(payload.durationSeconds)),
      notes: payload.notes?.trim() || null,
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

  revalidateWorkouts();
  redirect(`/workouts/${session.id}`);
}

export async function deleteSession(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  // Exercises and sets cascade from the session row.
  const { error } = await supabase.from("workout_sessions").delete().eq("id", id);

  if (error) return { ok: false, error: `Could not delete the workout: ${error.message}` };

  revalidateWorkouts();
  return { ok: true };
}
