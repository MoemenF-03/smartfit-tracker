import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { GoalHistoryEntry, Meal, SessionWithDetail, WeightLog } from "@/lib/types";

/**
 * Read-side data access. Every query is implicitly scoped to the caller by Row
 * Level Security, so no `.eq('user_id', …)` filter is needed for correctness —
 * where one appears it is only to help the planner use an index.
 *
 * Pure derivations over the returned rows live in `aggregate.ts` so Client
 * Components can use them too — this module is `server-only`.
 */

const SESSION_DETAIL_SELECT = "*, workout_exercises(*, workout_sets(*))";

// --- Nutrition -------------------------------------------------------------

export async function getMealsForDate(date: string): Promise<Meal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meals")
    .select("*")
    .eq("logged_on", date)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Could not load meals: ${error.message}`);
  return (data ?? []) as Meal[];
}

export async function getMealsBetween(start: string, end: string): Promise<Meal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meals")
    .select("*")
    .gte("logged_on", start)
    .lte("logged_on", end)
    .order("logged_on", { ascending: true });

  if (error) throw new Error(`Could not load nutrition history: ${error.message}`);
  return (data ?? []) as Meal[];
}

// --- Body weight -----------------------------------------------------------

export async function getWeightLogs(limit = 180): Promise<WeightLog[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("weight_logs")
    .select("*")
    .order("logged_on", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load weight history: ${error.message}`);
  // Return oldest → newest; charts read left to right.
  return ((data ?? []) as WeightLog[]).slice().reverse();
}

// --- Workouts --------------------------------------------------------------

export async function getSessions(limit = 100): Promise<SessionWithDetail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_DETAIL_SELECT)
    .order("performed_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load workouts: ${error.message}`);
  return sortDetail((data ?? []) as SessionWithDetail[]);
}

export async function getSessionsBetween(
  start: string,
  end: string,
): Promise<SessionWithDetail[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_DETAIL_SELECT)
    .gte("performed_on", start)
    .lte("performed_on", end)
    .order("performed_on", { ascending: true });

  if (error) throw new Error(`Could not load workouts: ${error.message}`);
  return sortDetail((data ?? []) as SessionWithDetail[]);
}

export async function getSessionById(id: string): Promise<SessionWithDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_sessions")
    .select(SESSION_DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Could not load workout: ${error.message}`);
  if (!data) return null;
  return sortDetail([data as SessionWithDetail])[0] ?? null;
}

/**
 * PostgREST does not guarantee ordering inside embedded resources, so the
 * exercise order and set order are restored here — once, centrally.
 */
function sortDetail(sessions: SessionWithDetail[]): SessionWithDetail[] {
  for (const session of sessions) {
    session.workout_exercises = (session.workout_exercises ?? []).sort(
      (a, b) => a.position - b.position,
    );
    for (const exercise of session.workout_exercises) {
      exercise.workout_sets = (exercise.workout_sets ?? []).sort(
        (a, b) => a.set_number - b.set_number,
      );
    }
  }
  return sessions;
}

/** Distinct exercise names this user has logged, most recent first. */
export async function getExerciseNames(limit = 400): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_exercises")
    .select("name, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) return [];

  const seen = new Set<string>();
  const names: string[] = [];
  for (const row of data ?? []) {
    const name = (row as { name: string }).name;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

// --- Goals -----------------------------------------------------------------

export async function getGoalHistory(limit = 30): Promise<GoalHistoryEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("goal_history")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load goal history: ${error.message}`);
  return (data ?? []) as GoalHistoryEntry[];
}
