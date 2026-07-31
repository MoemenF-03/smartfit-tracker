import { differenceInCalendarDays, format, subDays } from "date-fns";

import { sessionSetCount, sessionVolume } from "@/lib/aggregate";
import { normalizeExerciseKey } from "@/lib/exercise-key";
import { estimateOneRepMax, type FitnessPlan, type Goal } from "@/lib/fitness";
import { parseDateOnly } from "@/lib/format";
import { EXERCISE_LIBRARY } from "@/lib/reference-data";
import type { Meal, SessionWithDetail, WeightLog } from "@/lib/types";
import { sumBy } from "@/lib/utils";

/**
 * The numbers behind the AI review.
 *
 * Pure aggregation over already-fetched rows — the exact sibling of
 * `aggregate.ts`, with no `server-only` and no `next/headers`, so the review
 * card can share the readiness helper and the types with the server action.
 * Named `review-metrics` rather than `review` so it can never be confused with
 * the server-only prompt builder in `lib/ai/review.ts`.
 *
 * TWO PROPERTIES THIS FILE EXISTS TO GUARANTEE:
 *
 *  1. `ReviewMetrics` carries no absolute calendar date, no id and no free text
 *     beyond a sanitised exercise name. It is the whole payload the model ever
 *     sees, so making the *type* incapable of holding identifying data is a
 *     stronger defence than remembering not to send it. Coverage — which is
 *     inherently a list of dates — is a separate value produced by
 *     `coverageFrom()` and never reaches the prompt.
 *
 *  2. Calorie and macro averages are taken over days that actually have a meal
 *     row. Averaging across unlogged days turns someone who logged 4 of 7 days
 *     into an apparent ~1,100 kcal week, and the model then tells a cutting
 *     user to eat more. `nutritionDays` rides alongside every average so the
 *     model can say the log is too patchy instead of diagnosing from it.
 *
 * Every `numeric` column (weight_kg, calories, protein_g, workout_sets.weight_kg)
 * arrives from PostgREST as a string, so every arithmetic path below goes
 * through Number(). One miss concatenates into a garbage volume that is then
 * shipped to the model and stored for a week.
 */

export const REVIEW_WINDOW_DAYS = 28;
export const REVIEW_WEEKS = 4;
/** A review older than this is stale, and the card offers to refresh it. */
export const REVIEW_STALE_DAYS = 7;

export const MIN_NUTRITION_DAYS = 8;
export const MIN_SESSIONS = 4;
export const MIN_WEIGH_INS = 3;
/** ±10% of the calorie target still counts as hitting it. */
export const CALORIE_ADHERENCE_BAND = 0.1;

/** A review needs two weeks of elapsed time before a trend means anything. */
const MIN_SPAN_DAYS = 14;
/** How many of the three coverage thresholds must pass. */
const MIN_THRESHOLDS_MET = 2;

/** Top lifts reported, and the minimum sessions one needs to qualify. */
const MAX_LIFTS = 6;
const MIN_LIFT_SESSIONS = 2;

export type ReviewWeekIndex = 1 | 2 | 3 | 4;

/** One trailing week. Index 1 is the most recent 7 days. */
export interface ReviewWeek {
  index: ReviewWeekIndex;
  avgWeightKg: number | null;
  weighIns: number;
  /** Days in this week carrying at least one meal row. */
  nutritionDays: number;
  avgCalories: number | null;
  avgProteinG: number | null;
  avgCarbsG: number | null;
  avgFatsG: number | null;
  sessions: number;
  sets: number;
  volumeKg: number;
  avgSessionMinutes: number | null;
}

/** Progression on one movement: weeks 4–3 against weeks 2–1. */
export interface ReviewLift {
  /** Already through sanitiseExerciseName() — this string goes to the model. */
  name: string;
  sets: number;
  earlyBestE1rm: number;
  lateBestE1rm: number;
  changePct: number;
}

export interface ReviewGroupSets {
  group: string;
  sets: number;
}

export interface ReviewMetrics {
  goal: Goal;
  targetCalories: number;
  tdee: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatsTargetG: number;
  currentWeightKg: number | null;
  /** Over the window, earliest weekly average to latest. */
  weightChangeKg: number | null;
  weightChangePctPerWeek: number | null;
  /** Most recent first: index 1, 2, 3, 4. */
  weeks: ReviewWeek[];
  lifts: ReviewLift[];
  groupSets: ReviewGroupSets[];
  daysSinceLastSession: number | null;
  daysSinceLastWeighIn: number | null;
  daysSinceLastMealLog: number | null;
  /** Share of LOGGED days landing within CALORIE_ADHERENCE_BAND of target. */
  calorieAdherencePct: number | null;
  /** Share of LOGGED days meeting the protein target. */
  proteinHitPct: number | null;
  digest: string;
}

/**
 * What there is to review, as dates.
 *
 * Structurally identical to `ReviewCoverage` in queries.ts, and declared here
 * rather than imported so this module never reaches into a `server-only` one.
 */
export interface ReviewCoverageInput {
  mealDays: string[];
  sessionDates: string[];
  weighInDates: string[];
}

export interface ReviewReadiness {
  ready: boolean;
  /** Concrete sentences carrying the shortfall, ready to render as a checklist. */
  gaps: string[];
  nutritionDays: number;
  sessions: number;
  weighIns: number;
  spanDays: number;
}

export interface ReviewMetricsInput {
  /** From getToday() — the cookie-derived local date, never `new Date()`. */
  today: string;
  plan: FitnessPlan;
  weightLogs: readonly WeightLog[];
  meals: readonly Meal[];
  sessions: readonly SessionWithDetail[];
  goal: Goal;
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------

/**
 * The `days` ISO dates ending at `endISO`, oldest first.
 *
 * Same arithmetic as dateRange() in lib/dates, re-derived here on purpose: that
 * module reads the timezone cookie through `next/headers`, and importing it
 * would make this file server-only and lock the review card out of
 * assessReadiness().
 */
export function reviewWindow(endISO: string, days = REVIEW_WINDOW_DAYS): string[] {
  const end = parseDateOnly(endISO);
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i--) out.push(format(subDays(end, i), "yyyy-MM-dd"));
  return out;
}

/**
 * Date → week index, built from the window so bucketing is a string comparison.
 * Position 27 (today) is week 1; position 0 (27 days ago) is week 4.
 */
function weekIndexByDate(windowDates: string[]): Map<string, ReviewWeekIndex> {
  const out = new Map<string, ReviewWeekIndex>();
  windowDates.forEach((date, position) => {
    const index = REVIEW_WEEKS - Math.floor(position / 7);
    if (index >= 1 && index <= REVIEW_WEEKS) out.set(date, index as ReviewWeekIndex);
  });
  return out;
}

// ---------------------------------------------------------------------------
// Coverage & readiness
// ---------------------------------------------------------------------------

/**
 * Coverage derived from rows already in hand.
 *
 * The dashboard gets the same shape far more cheaply from getReviewCoverage()
 * (three column-only reads); this exists so the generation action, which has
 * already paid for the full rows, does not read them a second time.
 */
export function coverageFrom(input: {
  window: string[];
  meals: readonly Meal[];
  sessions: readonly SessionWithDetail[];
  weightLogs: readonly WeightLog[];
}): ReviewCoverageInput {
  const inWindow = new Set(input.window);
  const mealDays = new Set<string>();
  const weighInDates = new Set<string>();
  const sessionDates: string[] = [];

  for (const meal of input.meals) {
    if (inWindow.has(meal.logged_on)) mealDays.add(meal.logged_on);
  }
  for (const log of input.weightLogs) {
    if (inWindow.has(log.logged_on)) weighInDates.add(log.logged_on);
  }
  // Not deduped: two sessions in one day are two sessions.
  for (const session of input.sessions) {
    if (inWindow.has(session.performed_on)) sessionDates.push(session.performed_on);
  }

  return {
    mealDays: [...mealDays].sort(),
    sessionDates: sessionDates.sort(),
    weighInDates: [...weighInDates].sort(),
  };
}

/**
 * Is there enough logged to say anything honest?
 *
 * Two of the three thresholds, plus a fortnight of elapsed time. Two rather
 * than three because the three data types answer different questions and a
 * lifter who never weighs in can still get a useful training review — but a
 * single dense week is a snapshot, not a trend, hence the span floor.
 */
export function assessReadiness(coverage: ReviewCoverageInput): ReviewReadiness {
  const nutritionDays = coverage.mealDays.length;
  const sessions = coverage.sessionDates.length;
  const weighIns = coverage.weighInDates.length;

  const all = [...coverage.mealDays, ...coverage.sessionDates, ...coverage.weighInDates].sort();
  const first = all[0];
  const last = all[all.length - 1];
  const spanDays =
    first && last ? differenceInCalendarDays(parseDateOnly(last), parseDateOnly(first)) + 1 : 0;

  const gaps: string[] = [];
  if (nutritionDays < MIN_NUTRITION_DAYS) {
    gaps.push(`Log ${plural(MIN_NUTRITION_DAYS - nutritionDays, "more day", "more days")} of meals`);
  }
  if (sessions < MIN_SESSIONS) {
    gaps.push(`Record ${plural(MIN_SESSIONS - sessions, "more workout", "more workouts")}`);
  }
  if (weighIns < MIN_WEIGH_INS) {
    gaps.push(weighInGap(MIN_WEIGH_INS - weighIns));
  }
  if (spanDays < MIN_SPAN_DAYS) {
    gaps.push(`Keep logging for ${plural(MIN_SPAN_DAYS - spanDays, "more day", "more days")}`);
  }

  const met =
    (nutritionDays >= MIN_NUTRITION_DAYS ? 1 : 0) +
    (sessions >= MIN_SESSIONS ? 1 : 0) +
    (weighIns >= MIN_WEIGH_INS ? 1 : 0);

  return {
    ready: met >= MIN_THRESHOLDS_MET && spanDays >= MIN_SPAN_DAYS,
    gaps,
    nutritionDays,
    sessions,
    weighIns,
    spanDays,
  };
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? `1 ${singular}` : `${count} ${pluralForm}`;
}

function weighInGap(shortfall: number): string {
  if (shortfall === 1) return "Weigh in once more";
  if (shortfall === 2) return "Weigh in twice more";
  return `Weigh in ${shortfall} more times`;
}

// ---------------------------------------------------------------------------
// Names
// ---------------------------------------------------------------------------

/**
 * Exercise names are free text the user typed on the live session screen, and
 * they are the only user-authored string that reaches the model. Strip newlines
 * and punctuation so a name cannot be shaped into an instruction, and cap the
 * length so it cannot be shaped into a paragraph. Casing is preserved: it is
 * displayed back to the user in the review.
 */
export function sanitiseExerciseName(name: string): string {
  return name
    .replace(/[\r\n]+/g, " ")
    .replace(/[^\p{L}\p{N} -]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);
}

// ---------------------------------------------------------------------------
// Metrics
// ---------------------------------------------------------------------------

interface WeekAccumulator {
  weightSum: number;
  weighIns: number;
  mealDays: Map<string, { calories: number; proteinG: number; carbsG: number; fatsG: number }>;
  sessions: number;
  sets: number;
  volumeKg: number;
  durationSeconds: number;
}

interface LiftAccumulator {
  displayName: string;
  sets: number;
  sessionIds: Set<string>;
  earlyBest: number;
  lateBest: number;
}

const LIBRARY_GROUP_BY_KEY = new Map(
  EXERCISE_LIBRARY.map((exercise) => [normalizeExerciseKey(exercise.name), exercise.group]),
);

/** Anything the built-in library does not recognise. Never a user-typed string. */
const OTHER_GROUP = "Other";

export function buildReviewMetrics(input: ReviewMetricsInput): ReviewMetrics {
  const { today, plan, goal } = input;
  const windowDates = reviewWindow(today);
  const weekOf = weekIndexByDate(windowDates);

  const buckets = new Map<ReviewWeekIndex, WeekAccumulator>();
  for (const index of [1, 2, 3, 4] as const) buckets.set(index, emptyWeek());

  // --- Body weight ---------------------------------------------------------
  for (const log of input.weightLogs) {
    const bucket = bucketFor(buckets, weekOf.get(log.logged_on));
    if (!bucket) continue;
    bucket.weightSum += Number(log.weight_kg);
    bucket.weighIns += 1;
  }

  // --- Nutrition -----------------------------------------------------------
  // Keyed by date, not summed straight into the week, because the average must
  // divide by logged DAYS and not by rows or by 7.
  for (const meal of input.meals) {
    const bucket = bucketFor(buckets, weekOf.get(meal.logged_on));
    if (!bucket) continue;
    const day = bucket.mealDays.get(meal.logged_on) ?? {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatsG: 0,
    };
    day.calories += Number(meal.calories);
    day.proteinG += Number(meal.protein_g);
    day.carbsG += Number(meal.carbs_g);
    day.fatsG += Number(meal.fats_g);
    bucket.mealDays.set(meal.logged_on, day);
  }

  // --- Training ------------------------------------------------------------
  const lifts = new Map<string, LiftAccumulator>();
  const groupSets = new Map<string, number>();

  for (const session of input.sessions) {
    const index = weekOf.get(session.performed_on);
    const bucket = bucketFor(buckets, index);
    if (!bucket || !index) continue;

    bucket.sessions += 1;
    bucket.sets += sessionSetCount(session);
    bucket.volumeKg += sessionVolume(session);
    bucket.durationSeconds += Number(session.duration_seconds);

    // Weeks 4 and 3 are the baseline; weeks 2 and 1 are what it is compared to.
    const isEarly = index >= 3;

    for (const exercise of session.workout_exercises ?? []) {
      const key = normalizeExerciseKey(exercise.name);
      if (!key) continue;
      const sets = exercise.workout_sets ?? [];
      if (sets.length === 0) continue;

      const group = LIBRARY_GROUP_BY_KEY.get(key) ?? OTHER_GROUP;
      groupSets.set(group, (groupSets.get(group) ?? 0) + sets.length);

      const lift = lifts.get(key) ?? {
        displayName: exercise.name,
        sets: 0,
        sessionIds: new Set<string>(),
        earlyBest: 0,
        lateBest: 0,
      };
      lift.sets += sets.length;
      lift.sessionIds.add(session.id);

      for (const set of sets) {
        const e1rm = estimateOneRepMax(Number(set.reps), Number(set.weight_kg));
        if (isEarly) lift.earlyBest = Math.max(lift.earlyBest, e1rm);
        else lift.lateBest = Math.max(lift.lateBest, e1rm);
      }

      lifts.set(key, lift);
    }
  }

  // --- Shape the weekly rows, most recent first ----------------------------
  const weeks: ReviewWeek[] = ([1, 2, 3, 4] as const).map((index) => {
    const bucket = buckets.get(index) ?? emptyWeek();
    const days = [...bucket.mealDays.values()];
    const nutritionDays = days.length;

    return {
      index,
      avgWeightKg: bucket.weighIns > 0 ? oneDp(bucket.weightSum / bucket.weighIns) : null,
      weighIns: bucket.weighIns,
      nutritionDays,
      avgCalories: nutritionDays > 0 ? whole(sumBy(days, (d) => d.calories) / nutritionDays) : null,
      avgProteinG: nutritionDays > 0 ? whole(sumBy(days, (d) => d.proteinG) / nutritionDays) : null,
      avgCarbsG: nutritionDays > 0 ? whole(sumBy(days, (d) => d.carbsG) / nutritionDays) : null,
      avgFatsG: nutritionDays > 0 ? whole(sumBy(days, (d) => d.fatsG) / nutritionDays) : null,
      sessions: bucket.sessions,
      sets: bucket.sets,
      volumeKg: whole(bucket.volumeKg),
      avgSessionMinutes:
        bucket.sessions > 0 ? whole(bucket.durationSeconds / 60 / bucket.sessions) : null,
    };
  });

  // --- Adherence, over logged days only ------------------------------------
  const loggedDays = weeks.flatMap((week) => {
    const bucket = buckets.get(week.index);
    return bucket ? [...bucket.mealDays.values()] : [];
  });
  const band = plan.targetCalories * CALORIE_ADHERENCE_BAND;
  const withinBand = loggedDays.filter(
    (day) => Math.abs(day.calories - plan.targetCalories) <= band,
  ).length;
  const hitProtein = loggedDays.filter((day) => day.proteinG >= plan.proteinG).length;

  // --- Body-weight trend ---------------------------------------------------
  const trend = weightTrend(weeks);

  return finalise({
    goal,
    targetCalories: plan.targetCalories,
    tdee: plan.tdee,
    proteinTargetG: plan.proteinG,
    carbsTargetG: plan.carbsG,
    fatsTargetG: plan.fatsG,
    currentWeightKg: latestWeight(input.weightLogs, today),
    weightChangeKg: trend.changeKg,
    weightChangePctPerWeek: trend.pctPerWeek,
    weeks,
    lifts: topLifts(lifts),
    groupSets: [...groupSets.entries()]
      .map(([group, sets]) => ({ group, sets }))
      .sort((a, b) => b.sets - a.sets),
    daysSinceLastSession: daysSince(
      input.sessions.map((s) => s.performed_on),
      today,
    ),
    daysSinceLastWeighIn: daysSince(
      input.weightLogs.map((w) => w.logged_on),
      today,
    ),
    daysSinceLastMealLog: daysSince(
      input.meals.map((m) => m.logged_on),
      today,
    ),
    calorieAdherencePct:
      loggedDays.length > 0 ? whole((withinBand / loggedDays.length) * 100) : null,
    proteinHitPct: loggedDays.length > 0 ? whole((hitProtein / loggedDays.length) * 100) : null,
  });
}

function finalise(base: Omit<ReviewMetrics, "digest">): ReviewMetrics {
  return { ...base, digest: digestMetrics(base) };
}

function emptyWeek(): WeekAccumulator {
  return {
    weightSum: 0,
    weighIns: 0,
    mealDays: new Map(),
    sessions: 0,
    sets: 0,
    volumeKg: 0,
    durationSeconds: 0,
  };
}

function bucketFor(
  buckets: Map<ReviewWeekIndex, WeekAccumulator>,
  index: ReviewWeekIndex | undefined,
): WeekAccumulator | null {
  if (!index) return null;
  return buckets.get(index) ?? null;
}

/**
 * Change between the oldest and newest weeks that actually have a weigh-in.
 *
 * Weekly averages rather than raw first-and-last readings: day-to-day body
 * weight swings a kilo on water alone, and a review that calls that a trend is
 * worse than one that says nothing.
 */
function weightTrend(weeks: ReviewWeek[]): {
  changeKg: number | null;
  pctPerWeek: number | null;
} {
  const withWeight = weeks
    .map((week) => ({ index: week.index, kg: week.avgWeightKg }))
    .filter((entry): entry is { index: ReviewWeekIndex; kg: number } => entry.kg !== null);
  if (withWeight.length < 2) return { changeKg: null, pctPerWeek: null };

  // weeks is ordered 1 → 4, so the last entry is the oldest.
  const late = withWeight[0];
  const early = withWeight[withWeight.length - 1];
  const weeksApart = early.index - late.index;
  if (weeksApart <= 0 || early.kg <= 0) return { changeKg: null, pctPerWeek: null };

  const changeKg = late.kg - early.kg;
  return {
    changeKg: oneDp(changeKg),
    pctPerWeek: twoDp(((changeKg / early.kg) * 100) / weeksApart),
  };
}

function latestWeight(logs: readonly WeightLog[], today: string): number | null {
  let latest: WeightLog | null = null;
  for (const log of logs) {
    if (log.logged_on > today) continue;
    if (!latest || log.logged_on > latest.logged_on) latest = log;
  }
  return latest ? oneDp(Number(latest.weight_kg)) : null;
}

/**
 * The top movements by set count, dropped to those trained in at least two
 * sessions — a single session is one data point and its "progression" is noise.
 */
function topLifts(lifts: Map<string, LiftAccumulator>): ReviewLift[] {
  return [...lifts.values()]
    .filter((lift) => lift.sessionIds.size >= MIN_LIFT_SESSIONS)
    .sort((a, b) => b.sets - a.sets)
    .slice(0, MAX_LIFTS)
    .map((lift) => ({
      name: sanitiseExerciseName(lift.displayName),
      sets: lift.sets,
      earlyBestE1rm: oneDp(lift.earlyBest),
      lateBestE1rm: oneDp(lift.lateBest),
      // No baseline means no percentage — 0 is honest, an infinite gain is not.
      changePct:
        lift.earlyBest > 0 && lift.lateBest > 0
          ? oneDp(((lift.lateBest - lift.earlyBest) / lift.earlyBest) * 100)
          : 0,
    }))
    .filter((lift) => lift.name.length > 0);
}

/** Whole calendar days between the most recent date and today. Never negative. */
function daysSince(dates: readonly string[], today: string): number | null {
  let latest: string | null = null;
  for (const date of dates) {
    if (date > today) continue;
    if (!latest || date > latest) latest = date;
  }
  if (!latest) return null;
  return Math.max(0, differenceInCalendarDays(parseDateOnly(today), parseDateOnly(latest)));
}

function whole(value: number): number {
  return Number.isFinite(value) ? Math.round(value) : 0;
}

function oneDp(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : 0;
}

function twoDp(value: number): number {
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

// ---------------------------------------------------------------------------
// Digest
// ---------------------------------------------------------------------------

/**
 * A fingerprint of everything that would be sent.
 *
 * An identical digest on a stored review means nothing has moved, so a refresh
 * is answered from the row instead of the API — the single biggest saving
 * against a free tier of a few hundred calls a day. FNV-1a in plain TypeScript
 * rather than node:crypto so this stays runtime-agnostic and deterministic
 * across deploys; it is a change detector, never a security primitive.
 */
export function digestMetrics(metrics: Omit<ReviewMetrics, "digest">): string {
  return fnv1a(canonicalJson(metrics));
}

/**
 * JSON with object keys sorted, so a field reordered in the literal above does
 * not silently invalidate every stored digest.
 */
function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "null";
  if (typeof value === "boolean") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return "null";
}

function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    // Math.imul keeps the 32-bit FNV prime multiply inside int32; a plain `*`
    // overflows into a float and the hash stops being FNV at all.
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
