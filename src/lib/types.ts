import type { ActivityLevel, Gender, Goal } from "@/lib/fitness";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

/** `public.profiles` */
export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  age: number | null;
  gender: Gender | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal: Goal;
  onboarded: boolean;
  created_at: string;
  updated_at: string;
}

/**
 * A profile that has been through onboarding — every stat needed by the
 * calculations is guaranteed non-null. Narrow with `isCompleteProfile`.
 */
export interface CompleteProfile extends Profile {
  age: number;
  gender: Gender;
  height_cm: number;
  weight_kg: number;
  activity_level: ActivityLevel;
}

export function isCompleteProfile(p: Profile | null): p is CompleteProfile {
  return (
    !!p &&
    p.age !== null &&
    p.gender !== null &&
    p.height_cm !== null &&
    p.weight_kg !== null &&
    p.activity_level !== null
  );
}

/** `public.weight_logs` */
export interface WeightLog {
  id: string;
  user_id: string;
  weight_kg: number;
  logged_on: string;
  note: string | null;
  created_at: string;
}

/** `public.workout_sessions` */
export interface WorkoutSession {
  id: string;
  user_id: string;
  name: string;
  performed_on: string;
  duration_seconds: number;
  notes: string | null;
  /** The template this session was started from. Null once that template is deleted. */
  template_id: string | null;
  created_at: string;
}

/** `public.workout_exercises` */
export interface WorkoutExercise {
  id: string;
  session_id: string;
  user_id: string;
  name: string;
  position: number;
  created_at: string;
}

/** `public.workout_sets` */
export interface WorkoutSet {
  id: string;
  exercise_id: string;
  user_id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  rest_seconds: number;
  created_at: string;
}

/** A session joined with its exercises and their sets. */
export interface SessionWithDetail extends WorkoutSession {
  workout_exercises: (WorkoutExercise & { workout_sets: WorkoutSet[] })[];
}

/** `public.meals` */
export interface Meal {
  id: string;
  user_id: string;
  name: string;
  type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  /**
   * Grams logged, when known. NULL for manual entry, coach suggestions and
   * every row written before migration 003 — macros are stored absolutely and
   * are never re-derived from this.
   */
  quantity_g: number | null;
  logged_on: string;
  created_at: string;
}

/** `public.goal_history` */
export interface GoalHistoryEntry {
  id: string;
  user_id: string;
  goal: Goal;
  bmr: number;
  tdee: number;
  target_calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  weight_kg: number;
  created_at: string;
}

/** Sum of a day's meals. */
export interface DayTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

/** The shape every server action returns, so forms can render errors uniformly. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

// ---------------------------------------------------------------------------
// Migration 003 — workout templates, rest targets, meal templates, AI reviews
//
// Two unrelated "template" vocabularies live in this codebase. The workout side
// is WorkoutTemplate*/TemplateWithExercises, the meal side is
// MealTemplate*/TemplateWithItems; the prefixes exist so auto-import cannot
// quietly pick the wrong one.
//
// Numeric columns are typed `number` per the convention above, even though
// PostgREST delivers `numeric` as a string — every read site Number()s them.
// ---------------------------------------------------------------------------

/** `public.workout_templates` */
export interface WorkoutTemplate {
  id: string;
  user_id: string;
  name: string;
  notes: string | null;
  last_used_on: string | null;
  use_count: number;
  created_at: string;
  updated_at: string;
}

/** `public.workout_template_exercises` */
export interface WorkoutTemplateExercise {
  id: string;
  template_id: string;
  user_id: string;
  name: string;
  position: number;
  target_sets: number;
  target_reps: number;
  target_rest_seconds: number;
  /** Seed load for the first run only. Real history always wins over it. */
  target_weight_kg: number | null;
  created_at: string;
}

/** A template joined with its exercises. Embed key matches the PostgREST select. */
export interface TemplateWithExercises extends WorkoutTemplate {
  workout_template_exercises: WorkoutTemplateExercise[];
}

/** One set as it was actually performed, used to build the prefill. */
export interface LastSetPerformance {
  setNumber: number;
  weightKg: number;
  reps: number;
  restSeconds: number;
}

/** The most recent session in which an exercise was performed, whatever its template. */
export interface LastPerformance {
  exerciseName: string;
  performedOn: string;
  sets: LastSetPerformance[];
}

/**
 * One prefilled set row. `carried` marks a value that came from history rather
 * than the template, so the live screen can render it muted until it is edited.
 * There is deliberately no rest field: prefilling rest would permanently
 * disable the live screen's rest measurement for that set.
 */
export interface PrefillSet {
  weightKg: number | null;
  reps: number | null;
  carried: boolean;
}

export interface PrefillExercise {
  name: string;
  targetReps: number;
  /** A displayed hint and a countdown target — never a recorded rest_seconds. */
  targetRestSeconds: number;
  lastPerformedOn: string | null;
  sets: PrefillSet[];
}

/** Plain-serialisable: it crosses the server → client props boundary. */
export interface TemplatePrefill {
  templateId: string;
  templateName: string;
  notes: string | null;
  exercises: PrefillExercise[];
}

/** The lightweight shape the live screen needs to offer templates in place. */
export interface TemplateSummary {
  id: string;
  name: string;
  exerciseCount: number;
  lastUsedOn: string | null;
}

/**
 * `public.rest_targets` — one saved rest default per exercise name.
 * `target_seconds` is an `integer` column, so it arrives as a real number and
 * needs no Number() wrapping.
 */
export interface RestTarget {
  id: string;
  user_id: string;
  /** normalizeExerciseKey(name). Always recomputed server-side. */
  exercise_key: string;
  exercise_name: string;
  target_seconds: number;
  created_at: string;
  updated_at: string;
}

/** `public.meal_template_kind` */
export type MealTemplateKind = "meal" | "day";

/** `public.meal_templates` */
export interface MealTemplate {
  id: string;
  user_id: string;
  name: string;
  kind: MealTemplateKind;
  note: string | null;
  /** Set when captured from a logged day. Display only. */
  source_date: string | null;
  use_count: number;
  last_used_on: string | null;
  created_at: string;
  updated_at: string;
}

/** `public.meal_template_items` — column-for-column compatible with `Meal`. */
export interface MealTemplateItem {
  id: string;
  template_id: string;
  user_id: string;
  name: string;
  type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  quantity_g: number | null;
  position: number;
  created_at: string;
}

/** A meal template joined with its items. Embed key matches the PostgREST select. */
export interface TemplateWithItems extends MealTemplate {
  meal_template_items: MealTemplateItem[];
}

export const MEAL_TEMPLATE_KINDS: { value: MealTemplateKind; label: string }[] =
  [
    { value: "meal", label: "Single meal" },
    { value: "day", label: "Full day" },
  ];

/** `public.ai_review_status` */
export type AiReviewStatus = "ready" | "insufficient";

export type AiReviewVerdict = "on_track" | "adjust" | "off_track";

/** `public.ai_reviews` */
export interface AiReview {
  id: string;
  user_id: string;
  status: AiReviewStatus;
  /** The goal in force when this was generated; a switch invalidates the advice. */
  goal: Goal;
  period_start: string;
  period_end: string;
  trigger_kind: "manual" | "auto";
  model: string | null;
  input_digest: string;
  /**
   * jsonb, so it deserialises as `unknown` and may have been written by an
   * older shape. Every read goes through parseReviewContent().
   */
  content: unknown;
  created_at: string;
}

export interface AiReviewAction {
  area: "nutrition" | "training" | "tracking";
  text: string;
}

/**
 * The validated review body. There is deliberately no suggested calorie or
 * protein number anywhere in this contract: a stored AI target with an Apply
 * button would be a second source of truth that buildPlan() knows nothing about.
 */
export interface AiReviewContent {
  headline: string;
  verdict: AiReviewVerdict;
  assessment: string;
  nutrition: { finding: string; action: string };
  training: { finding: string; action: string; focusLifts: string[] };
  actions: AiReviewAction[];
  confidence: number;
  /** Only present on an `insufficient` row: what is still missing. */
  gaps?: string[];
}

const AI_REVIEW_VERDICTS: readonly AiReviewVerdict[] = [
  "on_track",
  "adjust",
  "off_track",
];

const AI_REVIEW_AREAS: readonly AiReviewAction["area"][] = [
  "nutrition",
  "training",
  "tracking",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === "string" ? value.trim() : "";
}

function readStringList(source: Record<string, unknown>, key: string): string[] {
  const value = source[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function readBlock(
  source: Record<string, unknown>,
  key: string,
): { finding: string; action: string } {
  const block = source[key];
  if (!isRecord(block)) return { finding: "", action: "" };
  return { finding: readString(block, "finding"), action: readString(block, "action") };
}

/**
 * Narrows a stored `ai_reviews.content` value with a default for every field.
 * Rows written by an older shape, or a half-validated response, must degrade to
 * an empty card rather than throw inside the dashboard render — which has no
 * error boundary of its own beyond app/error.tsx. Returns null only when the
 * value carries nothing renderable at all, so callers can fall back cleanly.
 */
export function parseReviewContent(value: unknown): AiReviewContent | null {
  if (!isRecord(value)) return null;

  const headline = readString(value, "headline");
  const assessment = readString(value, "assessment");
  const gaps = readStringList(value, "gaps");
  if (!headline && !assessment && gaps.length === 0) return null;

  const rawVerdict = value.verdict;
  const verdict = AI_REVIEW_VERDICTS.find((v) => v === rawVerdict);

  const training = readBlock(value, "training");
  const rawActions = Array.isArray(value.actions) ? value.actions : [];
  const rawConfidence = Number(value.confidence);

  return {
    headline,
    assessment,
    // Never default to "on_track": an unreadable verdict must not be shown as
    // reassurance the model never gave.
    verdict: verdict ?? "adjust",
    nutrition: readBlock(value, "nutrition"),
    training: {
      ...training,
      focusLifts: isRecord(value.training)
        ? readStringList(value.training, "focusLifts")
        : [],
    },
    actions: rawActions.reduce<AiReviewAction[]>((acc, entry) => {
      if (!isRecord(entry)) return acc;
      const text = readString(entry, "text");
      const area = AI_REVIEW_AREAS.find((a) => a === entry.area);
      if (text && area) acc.push({ area, text });
      return acc;
    }, []),
    confidence: Number.isFinite(rawConfidence)
      ? Math.min(1, Math.max(0, rawConfidence))
      : 0,
    ...(gaps.length > 0 ? { gaps } : {}),
  };
}
