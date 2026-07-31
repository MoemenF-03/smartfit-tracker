"use server";

import { requireOnboardedProfile } from "@/lib/auth";
import { getTranslations } from "next-intl/server";
import { getToday, resolveDateParam } from "@/lib/dates";
import { getMealTemplateById, getMealsForDate } from "@/lib/queries";
import { revalidateMealTemplates, revalidateNutrition } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import type {
  ActionResult,
  Meal,
  MealTemplateItem,
  MealTemplateKind,
  MealType,
} from "@/lib/types";
import { MEAL_TYPES } from "@/lib/types";
import { hasErrors, type FieldErrors, type ValidationCopy } from "@/lib/validation";

/**
 * Meal & full-day template mutations.
 *
 * Server actions are public endpoints, so every export re-authenticates and
 * re-reads anything that matters. The two "save what I already logged" paths
 * take an id and nothing else: accepting the rendered rows back from the client
 * would let a caller mint a template with arbitrary macros for the price of one
 * fetch call.
 *
 * `requireOnboardedProfile()` redirects by throwing NEXT_REDIRECT, so it is
 * always the first statement and never sits inside a try/catch — a catch would
 * swallow the redirect and hand a half-onboarded user a bogus result.
 *
 * Every name here is suffixed Meal* so it can never be auto-imported in place of
 * its workout-template counterpart in workouts/templates/actions.ts.
 */

const MEAL_TYPE_VALUES: MealType[] = MEAL_TYPES.map((slot) => slot.value);
const KIND_VALUES: MealTemplateKind[] = ["meal", "day"];

const MAX_ITEMS = 20;
const MAX_UNDO_IDS = 40;
/** Two meals whose calories differ by less than this are the same meal. */
const CALORIE_TOLERANCE = 0.5;

// --- Payloads ---------------------------------------------------------------

/** One row of the builder's draft. Grams ride along so an applied meal keeps them. */
export interface MealTemplateItemInput {
  name: string;
  type: MealType;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
  quantityG: number | null;
}

export interface MealTemplatePayload {
  name: string;
  kind: MealTemplateKind;
  note: string | null;
  items: MealTemplateItemInput[];
}

export type ApplyMode = "append" | "replace";

export interface ApplyTemplateInput {
  templateId: string;
  dateParam?: string;
  mode: ApplyMode;
  /** Single-meal templates only — drop "Overnight oats" into snack for once. */
  slotOverride?: MealType;
}

export interface ApplyOutcome {
  insertedIds: string[];
  inserted: number;
  skipped: number;
  replaced: number;
  mode: ApplyMode;
  date: string;
}

// --- Validation -------------------------------------------------------------
//
// The lib/validation helpers read FormData; these payloads arrive as plain
// objects from a transition, so the same FieldErrors/hasErrors contract is
// rebuilt over object fields rather than contorting the draft into a form.

function requiredName(
  v: ValidationCopy,
  value: unknown,
  key: string,
  errors: FieldErrors,
  label: string,
  max = 80,
): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    errors[key] = v("required", { label });
    return "";
  }
  if (text.length > max) {
    errors[key] = v("tooLong", { label, max });
    return text.slice(0, max);
  }
  return text;
}

function optionalNote(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  return text ? text.slice(0, 300) : null;
}

/** numeric(x, 1) on both tables, so anything finer is noise the DB would round anyway. */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A stored numeric, which PostgREST delivers as a string. */
function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? round1(parsed) : 0;
}

/** NULL survives as NULL: 0 g and "didn't weigh it" are different facts, and 0 fails the CHECK. */
function nullableNum(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? round1(parsed) : null;
}

function rangedField(
  v: ValidationCopy,
  value: unknown,
  key: string,
  errors: FieldErrors,
  label: string,
  min: number,
  max: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    errors[key] = v("mustBeNumber", { label });
    return 0;
  }
  if (parsed < min || parsed > max) {
    errors[key] = v("outOfRange", { label, min, max });
    return 0;
  }
  return round1(parsed);
}

// --- Row builders -----------------------------------------------------------

interface TemplateItemRow {
  user_id: string;
  name: string;
  type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  quantity_g: number | null;
  position: number;
}

interface TemplateHeaderRow {
  user_id: string;
  name: string;
  kind: MealTemplateKind;
  note: string | null;
  source_date: string | null;
}

function itemFromMeal(meal: Meal, userId: string, index: number): TemplateItemRow {
  return {
    user_id: userId,
    name: meal.name.slice(0, 80),
    type: meal.type,
    calories: num(meal.calories),
    protein_g: num(meal.protein_g),
    carbs_g: num(meal.carbs_g),
    fats_g: num(meal.fats_g),
    quantity_g: nullableNum(meal.quantity_g),
    position: index,
  };
}

/**
 * Header then items, with the parent removed again if the children fail.
 *
 * supabase-js has no transactions, so this compensating delete is the only
 * thing standing between a failed insert and a template that shows up in the
 * picker and then does nothing when used — the same reasoning as createSession.
 */
async function insertTemplateWithItems(
  header: TemplateHeaderRow,
  items: TemplateItemRow[],
): Promise<ActionResult<string>> {
  const supabase = await createClient();

  const { data: template, error: headerError } = await supabase
    .from("meal_templates")
    .insert(header)
    .select("id")
    .single();

  if (headerError || !template) {
    return {
      ok: false,
      error: "saveFailed",
    };
  }

  const templateId: string = template.id;

  // user_id is carried on every child row as well: the RLS with_check is a
  // plain auth.uid() = user_id with no join, so a missing one is rejected.
  const { error: itemsError } = await supabase
    .from("meal_template_items")
    .insert(items.map((item) => ({ ...item, template_id: templateId })));

  if (itemsError) {
    await supabase.from("meal_templates").delete().eq("id", templateId);
    return { ok: false, error: "saveFailed" };
  }

  revalidateMealTemplates();
  return { ok: true, data: templateId };
}

// --- Create -----------------------------------------------------------------

/** The builder's submit. Everything here is client-authored, so everything here is checked. */
export async function createMealTemplate(
  payload: MealTemplatePayload,
): Promise<ActionResult<string>> {
  const { user } = await requireOnboardedProfile();

  const errors: FieldErrors = {};
  const [v, f, tpl] = await Promise.all([
    getTranslations("validation"),
    getTranslations("fields"),
    getTranslations("templates"),
  ]);
  const name = requiredName(v, payload.name, "name", errors, f("templateName"));
  const note = optionalNote(payload.note);

  const kindIsKnown = KIND_VALUES.includes(payload.kind);
  if (!kindIsKnown) errors.kind = tpl("pickValidKind");
  const kind: MealTemplateKind = kindIsKnown ? payload.kind : "meal";

  const rawItems = Array.isArray(payload.items) ? payload.items : [];
  if (rawItems.length === 0) {
    return { ok: false, error: "emptyTemplate" };
  }
  if (rawItems.length > MAX_ITEMS) {
    return { ok: false, error: tpl("tooManyItems", { max: MAX_ITEMS }) };
  }

  // A single-meal template is one slot by definition; the first item decides it,
  // so the picker never has to explain why "Overnight oats" spans two sections.
  const sharedSlot: MealType | null =
    kind === "meal" && MEAL_TYPE_VALUES.includes(rawItems[0].type) ? rawItems[0].type : null;

  const items: TemplateItemRow[] = rawItems.map((item, index) => {
    const itemName = requiredName(v, item.name, `item-${index}-name`, errors, f("itemName"));
    const type = MEAL_TYPE_VALUES.includes(item.type) ? item.type : null;
    if (!type) errors[`item-${index}-type`] = tpl("pickValidSlot");

    return {
      user_id: user.id,
      name: itemName,
      type: sharedSlot ?? type ?? "snack",
      calories: rangedField(v, item.calories, `item-${index}-calories`, errors, f("calories"), 0, 20000),
      protein_g: rangedField(v, item.proteinG, `item-${index}-protein`, errors, f("protein"), 0, 2000),
      carbs_g: rangedField(v, item.carbsG, `item-${index}-carbs`, errors, f("carbs"), 0, 2000),
      fats_g: rangedField(v, item.fatsG, `item-${index}-fats`, errors, f("fats"), 0, 2000),
      // `== null` catches an absent field too: a blank quantity box must stay
      // NULL rather than becoming 0, which the column's `> 0` check rejects.
      quantity_g:
        item.quantityG == null
          ? null
          : rangedField(v, item.quantityG, `item-${index}-quantity`, errors, f("quantity"), 1, 5000),
      position: index,
    };
  });

  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors };
  }

  return insertTemplateWithItems(
    { user_id: user.id, name, kind, note, source_date: null },
    items,
  );
}

/**
 * "Save this day as a template."
 *
 * Takes no items: the date is resolved through resolveDateParam() and the meals
 * are re-read here, so the macros written are the ones actually logged.
 */
export async function createMealTemplateFromDate(
  name: string,
  note: string | null,
  dateParam?: string,
): Promise<ActionResult<string>> {
  const { user } = await requireOnboardedProfile();

  const errors: FieldErrors = {};
  const [v, f, tpl] = await Promise.all([
    getTranslations("validation"),
    getTranslations("fields"),
    getTranslations("templates"),
  ]);
  const cleanName = requiredName(v, name, "name", errors, f("templateName"));
  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors };
  }

  const date = await resolveDateParam(dateParam);
  const meals = await getMealsForDate(date);

  if (meals.length === 0) {
    return { ok: false, error: "nothingToSave" };
  }
  if (meals.length > MAX_ITEMS) {
    return {
      ok: false,
      error: tpl("tooManyItemsDay", { max: MAX_ITEMS, count: meals.length }),
    };
  }

  return insertTemplateWithItems(
    {
      user_id: user.id,
      name: cleanName,
      kind: "day",
      note: optionalNote(note),
      source_date: date,
    },
    meals.map((meal, index) => itemFromMeal(meal, user.id, index)),
  );
}

/** The bookmark on a single logged meal. Re-read by id; RLS scopes the lookup. */
export async function createMealTemplateFromMeal(
  mealId: string,
  name: string,
): Promise<ActionResult<string>> {
  const { user } = await requireOnboardedProfile();

  const errors: FieldErrors = {};
  const [v, f, tpl] = await Promise.all([
    getTranslations("validation"),
    getTranslations("fields"),
    getTranslations("templates"),
  ]);
  const cleanName = requiredName(v, name, "name", errors, f("templateName"));
  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("meals")
    .select("*")
    .eq("id", mealId)
    .maybeSingle();

  if (error) return { ok: false, error: "loadFailed" };
  if (!data) return { ok: false, error: "notFound" };

  const meal = data as Meal;

  return insertTemplateWithItems(
    {
      user_id: user.id,
      name: cleanName,
      kind: "meal",
      note: null,
      source_date: meal.logged_on,
    },
    [itemFromMeal(meal, user.id, 0)],
  );
}

// --- Manage -----------------------------------------------------------------

export async function renameMealTemplate(id: string, name: string): Promise<ActionResult> {
  await requireOnboardedProfile();

  const errors: FieldErrors = {};
  const [v, f, tpl] = await Promise.all([
    getTranslations("validation"),
    getTranslations("fields"),
    getTranslations("templates"),
  ]);
  const cleanName = requiredName(v, name, "name", errors, f("templateName"));
  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors };
  }

  const supabase = await createClient();
  // RLS already makes a foreign id update nothing, but a silent no-op reads as
  // success — re-select so a stale card gets a real message instead.
  const { data: existing } = await supabase
    .from("meal_templates")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (!existing) return { ok: false, error: "notFound" };

  const { error } = await supabase
    .from("meal_templates")
    .update({ name: cleanName })
    .eq("id", id);

  if (error) return { ok: false, error: "saveFailed" };

  revalidateMealTemplates();
  return { ok: true };
}

export async function deleteMealTemplate(id: string): Promise<ActionResult> {
  await requireOnboardedProfile();

  const supabase = await createClient();
  // Items cascade from the template row. Meals already applied from it are
  // ordinary meals and are untouched.
  const { error } = await supabase.from("meal_templates").delete().eq("id", id);

  if (error) return { ok: false, error: "deleteFailed" };

  revalidateMealTemplates();
  return { ok: true };
}

// --- Apply ------------------------------------------------------------------

/**
 * The exact-duplicate skip.
 *
 * Load-bearing rather than a nicety: a double-tap on Use — a modal with a
 * network round trip in the middle — is the realistic way a day gets doubled,
 * and this is what makes the second apply a no-op. Calories are compared
 * numerically with a tolerance because PostgREST returns numeric as a string,
 * where "350" and "350.0" are the same meal and `===` says otherwise.
 */
function alreadyLogged(
  existing: readonly Meal[],
  item: MealTemplateItem,
  type: MealType,
): boolean {
  const name = item.name.trim().toLowerCase();
  const calories = Number(item.calories);
  return existing.some(
    (meal) =>
      meal.type === type &&
      meal.name.trim().toLowerCase() === name &&
      Math.abs(Number(meal.calories) - calories) < CALORIE_TOLERANCE,
  );
}

interface MealRow {
  user_id: string;
  name: string;
  type: MealType;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  quantity_g: number | null;
  logged_on: string;
}

function mealFromItem(
  item: MealTemplateItem,
  type: MealType,
  userId: string,
  date: string,
): MealRow {
  return {
    user_id: userId,
    name: item.name.slice(0, 80),
    type,
    calories: num(item.calories),
    protein_g: num(item.protein_g),
    carbs_g: num(item.carbs_g),
    fats_g: num(item.fats_g),
    // Straight column copy — precision matches on both tables. Macros are never
    // re-derived from grams here, for the same reason addMeal does not.
    quantity_g: nullableNum(item.quantity_g),
    logged_on: date,
  };
}

export async function applyTemplate(
  input: ApplyTemplateInput,
): Promise<ActionResult<ApplyOutcome>> {
  const { user } = await requireOnboardedProfile();

  const date = await resolveDateParam(input.dateParam);
  const today = await getToday();
  // DateNavigator already refuses to walk forward; the action enforces it
  // independently because it is a public endpoint. Past dates stay allowed —
  // backfilling yesterday is legitimate.
  if (date > today) return { ok: false, error: "futureDate" };

  const template = await getMealTemplateById(input.templateId);
  if (!template) return { ok: false, error: "notFound" };

  const items = template.meal_template_items;
  if (items.length === 0) {
    return { ok: false, error: "emptyTemplate" };
  }

  // Replace is a full-day affordance only — wiping a logged day to drop in one
  // meal is never what someone meant. Coerced rather than rejected so a stale
  // dialog still does the safe thing.
  const mode: ApplyMode =
    input.mode === "replace" && template.kind === "day" ? "replace" : "append";

  const slotOverride =
    template.kind === "meal" &&
    input.slotOverride !== undefined &&
    MEAL_TYPE_VALUES.includes(input.slotOverride)
      ? input.slotOverride
      : null;

  const existing = await getMealsForDate(date);

  const candidates = items.map((item) => ({ item, type: slotOverride ?? item.type }));
  const pending =
    mode === "replace"
      ? candidates
      : candidates.filter(({ item, type }) => !alreadyLogged(existing, item, type));
  const skipped = candidates.length - pending.length;

  if (pending.length === 0) {
    return {
      ok: true,
      data: { insertedIds: [], inserted: 0, skipped, replaced: 0, mode, date },
    };
  }

  const supabase = await createClient();
  const { data: insertedRows, error: insertError } = await supabase
    .from("meals")
    .insert(pending.map(({ item, type }) => mealFromItem(item, type, user.id, date)))
    .select("id");

  if (insertError || !insertedRows) {
    return {
      ok: false,
      error: "applyFailed",
    };
  }

  const insertedIds: string[] = insertedRows.map((row: { id: string }) => row.id);

  let replaced = 0;
  if (mode === "replace" && existing.length > 0) {
    // Insert first, delete second, and delete the exact ids read *before* the
    // insert. Delete-first is the obvious order and the dangerous one: there are
    // no transactions here, so a failed insert would leave the day wiped with
    // nothing to restore. `.eq('logged_on', date)` is wrong for the same reason
    // — it would take the rows just written, plus anything logged in between.
    const staleIds = existing.map((meal) => meal.id);
    const { error: deleteError } = await supabase.from("meals").delete().in("id", staleIds);

    if (deleteError) {
      return {
        ok: false,
        error: "replacePartial",
      };
    }
    replaced = staleIds.length;
  }

  // Display counter only, and deliberately unchecked: a read-modify-write can
  // lose a count under a double apply, and neither that nor an outright failure
  // is worth losing a correctly applied day over.
  await supabase
    .from("meal_templates")
    .update({ use_count: Number(template.use_count) + 1, last_used_on: today })
    .eq("id", template.id);

  revalidateNutrition();
  revalidateMealTemplates();

  return {
    ok: true,
    data: { insertedIds, inserted: insertedIds.length, skipped, replaced, mode, date },
  };
}

/**
 * The 10-second Undo on the apply toast.
 *
 * Offered for append only — replace deletes rows this cannot bring back, and
 * re-posting them from the client would be client-sent macros written as truth.
 * Deleting meals by id is authority the client already holds through deleteMeal
 * and RLS scopes it; the cap only bounds a pathological payload.
 */
export async function undoApply(mealIds: string[]): Promise<ActionResult> {
  await requireOnboardedProfile();

  const ids = (Array.isArray(mealIds) ? mealIds : [])
    .filter((id): id is string => typeof id === "string" && id.length > 0)
    .slice(0, MAX_UNDO_IDS);

  if (ids.length === 0) return { ok: true };

  const supabase = await createClient();
  const { error } = await supabase.from("meals").delete().in("id", ids);

  if (error) return { ok: false, error: "undoFailed" };

  revalidateNutrition();
  return { ok: true };
}
