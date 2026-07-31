import "server-only";

import { normalizeExerciseKey } from "@/lib/exercise-key";
import { createClient } from "@/lib/supabase/server";
import type {
  AiReview,
  GoalHistoryEntry,
  LastPerformance,
  LastSetPerformance,
  Meal,
  RestTarget,
  SessionWithDetail,
  TemplateWithExercises,
  TemplateWithItems,
  WeightLog,
  WorkoutSet,
} from "@/lib/types";

/**
 * Read-side data access. Every query is implicitly scoped to the caller by Row
 * Level Security, so no `.eq('user_id', …)` filter is needed for correctness —
 * where one appears it is only to help the planner use an index.
 *
 * Pure derivations over the returned rows live in `aggregate.ts` so Client
 * Components can use them too — this module is `server-only`.
 */

const SESSION_DETAIL_SELECT = "*, workout_exercises(*, workout_sets(*))";
const TEMPLATE_DETAIL_SELECT = "*, workout_template_exercises(*)";
const MEAL_TEMPLATE_SELECT = "*, meal_template_items(*)";

// --- Nutrition -------------------------------------------------------------

export async function getMealsForDate(date: string): Promise<Meal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meals")
    .select("*")
    .eq("logged_on", date)
    // The id tiebreaker is not cosmetic: applying a day template inserts every
    // meal in one statement, and now() is transaction-start time, so all of
    // those rows share a created_at to the microsecond. Without a stable second
    // key they reshuffle inside their slot on every render.
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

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

/** Saved meals and saved days, newest first. */
export async function getMealTemplates(limit = 100): Promise<TemplateWithItems[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_templates")
    .select(MEAL_TEMPLATE_SELECT)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Could not load meal templates: ${error.message}`);
  return sortTemplateItems((data ?? []) as TemplateWithItems[]);
}

export async function getMealTemplateById(id: string): Promise<TemplateWithItems | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meal_templates")
    .select(MEAL_TEMPLATE_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Could not load meal template: ${error.message}`);
  if (!data) return null;
  return sortTemplateItems([data as TemplateWithItems])[0] ?? null;
}

/** Same reason as sortDetail(): PostgREST does not order embedded resources. */
function sortTemplateItems(templates: TemplateWithItems[]): TemplateWithItems[] {
  for (const template of templates) {
    template.meal_template_items = (template.meal_template_items ?? []).sort(
      (a, b) => a.position - b.position,
    );
  }
  return templates;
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

/** Workout blueprints, most recently used first. */
export async function getWorkoutTemplates(): Promise<TemplateWithExercises[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_templates")
    .select(TEMPLATE_DETAIL_SELECT)
    // nullsFirst: false keeps a never-used template below everything that has
    // actually been trained, rather than at the top where Postgres puts nulls
    // by default in a descending sort.
    .order("last_used_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) throw new Error(`Could not load templates: ${error.message}`);
  return sortTemplateExercises((data ?? []) as TemplateWithExercises[]);
}

export async function getWorkoutTemplateById(
  id: string,
): Promise<TemplateWithExercises | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workout_templates")
    .select(TEMPLATE_DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(`Could not load template: ${error.message}`);
  if (!data) return null;
  return sortTemplateExercises([data as TemplateWithExercises])[0] ?? null;
}

/** Same reason as sortDetail(): PostgREST does not order embedded resources. */
function sortTemplateExercises(
  templates: TemplateWithExercises[],
): TemplateWithExercises[] {
  for (const template of templates) {
    template.workout_template_exercises = (
      template.workout_template_exercises ?? []
    ).sort((a, b) => a.position - b.position);
  }
  return templates;
}

/**
 * Saved rest defaults, keyed by `normalizeExerciseKey(name)`.
 *
 * Returns a plain object rather than a Map so the result can be handed straight
 * to a Client Component as a prop, and `{}` on error like getExerciseNames() —
 * a missing target falls back to the heuristic ladder in `lib/rest.ts`, so it
 * is never worth failing a page render over.
 */
export async function getRestTargets(): Promise<Record<string, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rest_targets")
    .select("exercise_key, target_seconds");

  if (error) return {};

  const targets: Record<string, number> = {};
  for (const row of (data ?? []) as Pick<
    RestTarget,
    "exercise_key" | "target_seconds"
  >[]) {
    // No Number(): target_seconds is an `integer` column, so it arrives as a
    // real number, unlike the `numeric` columns wrapped everywhere else.
    targets[row.exercise_key] = row.target_seconds;
  }
  return targets;
}

/** The row shape of the last-performance select, which PostgREST types loosely. */
interface PerformanceRow {
  name: string;
  created_at: string;
  // A to-one embed comes back as an object, but PostgREST has historically
  // returned an array for the same shape — accept both rather than guess.
  workout_sessions: { performed_on: string } | { performed_on: string }[] | null;
  workout_sets: WorkoutSet[] | null;
}

/**
 * The most recent performance of each named exercise, whatever session it
 * happened in. This is what makes a template open with real weights in the
 * boxes, and it is deliberately NOT scoped to the template: the last time you
 * benched is the last time you benched, ad-hoc session or not.
 */
export async function getLastPerformanceByExercise(
  names: string[],
): Promise<Map<string, LastPerformance>> {
  const out = new Map<string, LastPerformance>();

  // Dedupe on the shared key first, so a template listing the same movement
  // twice does not widen the filter or waste half the row budget.
  const wanted = new Map<string, string>();
  for (const name of names) {
    const key = normalizeExerciseKey(name);
    if (key && !wanted.has(key)) wanted.set(key, name);
  }
  if (wanted.size === 0) return out;

  const supabase = await createClient();

  // `.in('name', names)` is case- and whitespace-sensitive: "bench press" typed
  // today would miss "Bench Press" stored on the template and the prefill would
  // come back blank with no error anywhere — the worst failure mode there is.
  // One `.or()` of ilike terms keeps it to a single round trip. Internal double
  // quotes are stripped because each value is quoted inside the filter, and an
  // unescaped one would let a name containing a comma or a parenthesis corrupt
  // the entire expression.
  const filter = [...wanted.values()]
    .map((name) => `name.ilike."${name.replace(/"/g, "")}"`)
    .join(",");

  const { data, error } = await supabase
    .from("workout_exercises")
    .select("name, created_at, workout_sessions!inner(performed_on), workout_sets(*)")
    .or(filter)
    // Ordering before the cut matters: the limit is a budget, and without it
    // Postgres is free to hand back the oldest rows and the prefill silently
    // reflects a workout from months ago.
    .order("created_at", { ascending: false })
    .limit(wanted.size * 8);

  // A blank prefill is a far better outcome than a page that will not render.
  if (error) return out;

  const rows = (data ?? []) as PerformanceRow[];
  const performedOn = (row: PerformanceRow): string => {
    const session = Array.isArray(row.workout_sessions)
      ? row.workout_sessions[0]
      : row.workout_sessions;
    return session?.performed_on ?? "";
  };

  const candidates = rows.slice().sort((a, b) => {
    const byDate = performedOn(b).localeCompare(performedOn(a));
    if (byDate !== 0) return byDate;
    return b.created_at.localeCompare(a.created_at);
  });

  for (const row of candidates) {
    const key = normalizeExerciseKey(row.name);
    // Sorted newest first, so the first row per key is the one we want.
    if (!wanted.has(key) || out.has(key)) continue;

    const sets: LastSetPerformance[] = (row.workout_sets ?? [])
      .slice()
      .sort((a, b) => a.set_number - b.set_number)
      .map((set) => ({
        setNumber: Number(set.set_number),
        weightKg: Number(set.weight_kg),
        reps: Number(set.reps),
        restSeconds: Number(set.rest_seconds),
      }));
    if (sets.length === 0) continue;

    out.set(key, {
      exerciseName: row.name,
      performedOn: performedOn(row),
      sets,
    });
  }

  return out;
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

// --- AI reviews ------------------------------------------------------------

/** How much there is to review. Dates only — see getReviewCoverage(). */
export interface ReviewCoverage {
  /** Distinct dates carrying at least one meal, oldest first. */
  mealDays: string[];
  /** One entry per session: two sessions in a day are two sessions, not one. */
  sessionDates: string[];
  /** Distinct dates carrying a weigh-in, oldest first. */
  weighInDates: string[];
}

/**
 * The stored review the dashboard renders. One indexed row, and the only thing
 * a normal page load pays for the whole feature — reviews are generated by an
 * explicit action, never during a render.
 *
 * Returns null on error rather than throwing: an unreadable review card is a
 * missing card, not a broken dashboard.
 */
export async function getLatestAiReview(): Promise<AiReview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_reviews")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) return null;
  return (data as AiReview | null) ?? null;
}

/**
 * Rows written since `iso` (a full timestamp, not a date). This is the free-tier
 * rate limit, so it throws on error rather than reporting zero — failing closed
 * costs the user a retry, failing open costs them their daily quota.
 */
export async function getAiReviewCountSince(iso: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("ai_reviews")
    .select("id", { count: "exact", head: true })
    .gte("created_at", iso);

  if (error) throw new Error(`Could not read review history: ${error.message}`);
  return count ?? 0;
}

/**
 * Three column-only reads over the review window.
 *
 * The dashboard pays this on every load, which is exactly why it selects single
 * date columns and no embedded resources — reaching for SESSION_DETAIL_SELECT
 * here would drag every set of every session into a page that only needs to
 * know whether there is enough logged to review.
 */
export async function getReviewCoverage(
  start: string,
  end: string,
): Promise<ReviewCoverage> {
  const supabase = await createClient();

  const [mealRows, sessionRows, weightRows] = await Promise.all([
    supabase.from("meals").select("logged_on").gte("logged_on", start).lte("logged_on", end),
    supabase
      .from("workout_sessions")
      .select("performed_on")
      .gte("performed_on", start)
      .lte("performed_on", end),
    supabase
      .from("weight_logs")
      .select("logged_on")
      .gte("logged_on", start)
      .lte("logged_on", end),
  ]);

  // A failed read leaves `data` null and the corresponding list empty, which the
  // readiness check reads as "not enough logged yet" — an honest degradation,
  // and one that never blocks the dashboard.
  return {
    mealDays: distinctDates(readColumn(mealRows.data, "logged_on")),
    sessionDates: readColumn(sessionRows.data, "performed_on").sort(),
    weighInDates: distinctDates(readColumn(weightRows.data, "logged_on")),
  };
}

function readColumn(rows: unknown, column: string): string[] {
  if (!Array.isArray(rows)) return [];
  const out: string[] = [];
  for (const row of rows as Record<string, unknown>[]) {
    const value = row[column];
    if (typeof value === "string") out.push(value);
  }
  return out;
}

function distinctDates(values: string[]): string[] {
  return [...new Set(values)].sort();
}
