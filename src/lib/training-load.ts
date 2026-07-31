/**
 * Working-load maths for suggested sessions.
 *
 * Every weight this app proposes is computed here, from a 1RM the lifter's own
 * sets have already demonstrated. The model that picks the exercises never
 * picks the load — it may only nudge this number within MAX_LOAD_ADJUST_PCT,
 * and a language model that has hallucinated a squat 50 kg over someone's best
 * has caused an injury, not a bad suggestion.
 *
 * Pure, and deliberately not `server-only`: the live session screen renders
 * "82% of your best" from the same functions the server used to derive it.
 */

import { estimateOneRepMax, type Goal } from "@/lib/fitness";

/**
 * Reps left in the tank on a working set, by goal.
 *
 * This is the whole intensity model, and it is expressed in reps rather than a
 * percentage on purpose: "leave 2 in reserve" is a thing a lifter can verify
 * against the set they just did, whereas "87% of your max" is a number nobody
 * can feel. Cutting gets one more because a deficit buys less recovery, and the
 * cost of being wrong under a loaded bar is not symmetric.
 *
 * Bulking and maintenance deliberately share a value. What separates those two
 * goals is how much you eat and how much volume you can recover from, not how
 * close to failure a given set should sit — inventing a difference here would
 * make the feature look richer while making the number less honest.
 */
const REPS_IN_RESERVE: Record<Goal, number> = {
  bulking: 2,
  maintenance: 2,
  shredding: 3,
};

/**
 * How far the model may move a computed load, in percent.
 *
 * Wide enough to express "you pressed heavy two days ago, back off"; far too
 * narrow to turn a 90 kg squat into a 140 kg one.
 */
export const MAX_LOAD_ADJUST_PCT = 10;

/** Below this, loads are dumbbell-sized and 2.5 kg jumps are too coarse. */
const FINE_ROUNDING_BELOW_KG = 20;

/**
 * Round to something that exists on a gym floor.
 *
 * A barbell moves in 2.5 kg steps (a 1.25 kg plate per side); dumbbells and
 * cable stacks step finer. Suggesting 76.3 kg would be arithmetically honest
 * and physically unloadable.
 */
export function roundToPlate(kg: number): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  const step = kg < FINE_ROUNDING_BELOW_KG ? 1 : 2.5;
  return Math.max(step, Math.round(kg / step) * step);
}

/**
 * Same grid, but never upward — for ceilings, where rounding to nearest would
 * step back over the limit it was applied to enforce.
 */
function roundDownToPlate(kg: number): number {
  if (!Number.isFinite(kg) || kg <= 0) return 0;
  const step = kg < FINE_ROUNDING_BELOW_KG ? 1 : 2.5;
  return Math.max(step, Math.floor(kg / step) * step);
}

/**
 * The load this lifter should use for `targetReps`, given what they have
 * actually lifted.
 *
 * Epley run backwards. `estimateOneRepMax` maps (reps, weight) → 1RM; solving
 * it for weight gives the load that would take you to failure at exactly N
 * reps. Asking for `targetReps + reserve` instead yields the lighter load that
 * leaves `reserve` reps unspent — the same formula, so a suggestion can never
 * drift from the 1RM the analytics page reports.
 */
export function workingLoadKg(e1rmKg: number, targetReps: number, goal: Goal): number {
  if (!Number.isFinite(e1rmKg) || e1rmKg <= 0) return 0;
  if (!Number.isFinite(targetReps) || targetReps <= 0) return 0;
  const reserve = REPS_IN_RESERVE[goal];
  return e1rmKg / (1 + (targetReps + reserve) / 30);
}

export interface SuggestedLoad {
  /** What to put in the box, rounded to a loadable weight. */
  weightKg: number;
  /** The same figure before the model's nudge — what the maths alone said. */
  baselineKg: number;
  /** Share of the lifter's estimated 1RM, for the "82% of your best" label. */
  pctOfE1rm: number;
  /** The nudge actually applied, after clamping. 0 when the model declined. */
  adjustPct: number;
  /** The 1RM this was derived from, so the UI can show its provenance. */
  e1rmKg: number;
}

/**
 * Turn a demonstrated 1RM into a set-ready load.
 *
 * Returns null rather than a number whenever the history cannot support one —
 * an unlogged movement gets a blank box, exactly as it does everywhere else in
 * this app. A guessed first load is the one number a lifter cannot sanity-check
 * against their own memory.
 */
export function suggestLoad(input: {
  e1rmKg: number;
  targetReps: number;
  goal: Goal;
  /** The model's requested nudge. Clamped here; callers need not pre-check. */
  adjustPct?: number;
}): SuggestedLoad | null {
  const baseline = workingLoadKg(input.e1rmKg, input.targetReps, input.goal);
  if (baseline <= 0) return null;

  const adjustPct = clampAdjust(input.adjustPct);

  /**
   * Hard ceiling at the demonstrated 1RM.
   *
   * The reserve model already keeps working sets well under it for any real rep
   * count, but a single with a +10% nudge lands just above — 102.5 kg against a
   * 101.3 kg estimate. That is a max attempt the lifter has not earned, arrived
   * at by arithmetic rather than by anyone deciding to try it, which is the
   * exact class of suggestion this module exists to make impossible.
   */
  const adjusted = Math.min(baseline * (1 + adjustPct / 100), input.e1rmKg);
  const weightKg = Math.min(roundToPlate(adjusted), roundDownToPlate(input.e1rmKg));
  if (weightKg <= 0) return null;

  return {
    weightKg,
    baselineKg: roundToPlate(baseline),
    // Computed from the rounded load, so the percentage explains the number on
    // screen rather than the unrounded one behind it.
    pctOfE1rm: Math.round((weightKg / input.e1rmKg) * 100),
    adjustPct,
    e1rmKg: input.e1rmKg,
  };
}

/** NaN, undefined and ±999 all collapse to something inside the band. */
export function clampAdjust(pct: number | undefined): number {
  if (typeof pct !== "number" || !Number.isFinite(pct)) return 0;
  return Math.max(-MAX_LOAD_ADJUST_PCT, Math.min(MAX_LOAD_ADJUST_PCT, Math.round(pct)));
}

/**
 * Best estimated 1RM across a set of performances.
 *
 * Takes the max rather than the most recent: a heavy triple from three weeks
 * ago is better evidence of current strength than yesterday's light back-off
 * set, and Epley already puts both on the same scale.
 */
export function bestE1rm(sets: readonly { reps: number; weightKg: number }[]): number {
  let best = 0;
  for (const set of sets) {
    best = Math.max(best, estimateOneRepMax(set.reps, set.weightKg));
  }
  return best;
}

/**
 * The rep count a target string commits to, e.g. "6-8" → 8.
 *
 * The top of the range, not the bottom. The load is computed from whatever this
 * returns, so taking the high end makes the suggested weight the lighter of the
 * two readings — and the box and the bar then agree, which they would not if
 * the row said 6 and the weight assumed 8.
 */
export function repsFromTarget(target: string): number {
  const matches = target.match(/\d+/g);
  if (!matches || matches.length === 0) return 0;
  const numbers = matches.map(Number).filter((n) => Number.isFinite(n) && n > 0);
  if (numbers.length === 0) return 0;
  return Math.min(100, Math.max(...numbers));
}
