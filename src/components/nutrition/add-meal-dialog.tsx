"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { CircleAlert, Search, Sparkles, Wand2 } from "lucide-react";

import { estimateFoodAction } from "@/app/(app)/nutrition/ai-actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { CHART_COLORS } from "@/components/charts/chart-core";
import { caloriesFromMacros, scaleMacrosPer100g, type Per100gMacros } from "@/lib/fitness";
import { FOOD_LIBRARY, scalePreset, type FoodPreset } from "@/lib/reference-data";
import { MEAL_TYPES, type MealType } from "@/lib/types";
import { formatDateRelative } from "@/lib/format";
import type { FieldErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";

/**
 * What the dialog hands back.
 *
 * Exported so callers type against this instead of re-declaring it
 * structurally — a duplicate of a six-field shape drifts the moment a seventh
 * field arrives, which is exactly what `quantity` is.
 *
 * Every field is the raw string from its input. Blank `quantity` means "did not
 * weigh it", which is a different fact from 0 g and must survive as such all
 * the way to the nullable `meals.quantity_g` column.
 */
export interface MealDraft {
  name: string;
  type: MealType;
  quantity: string;
  calories: string;
  protein: string;
  carbs: string;
  fats: string;
}

const EMPTY: MealDraft = {
  name: "",
  type: "breakfast",
  quantity: "",
  calories: "",
  protein: "",
  carbs: "",
  fats: "",
};

interface EstimateBanner {
  label: string;
  confidence: number;
  cached: boolean;
}

/**
 * What the four macro fields are currently derived from, if anything.
 *
 * This is the whole scaling state machine: while a basis is set, editing the
 * quantity rewrites the macros from it; touching a macro by hand clears it, so
 * a later quantity edit can never stomp a hand correction. `null` means the
 * numbers are the user's own and quantity is nothing but metadata.
 */
type Basis =
  | { kind: "preset"; label: string; food: FoodPreset }
  | { kind: "ai"; label: string; per100: Per100gMacros };

/** Presets rescale through scalePreset() so the authored serving stays verbatim. */
function scaleBasis(basis: Basis, grams: number): Per100gMacros {
  return basis.kind === "preset"
    ? scalePreset(basis.food, grams)
    : scaleMacrosPer100g(basis.per100, grams);
}

/**
 * Add-meal sheet.
 *
 * Three ways in, in increasing order of effort: pick from the built-in food
 * list, describe the food and let the model estimate it, or type the numbers.
 * All three land in the same editable fields — an AI estimate is a starting
 * point that the user confirms, never a value written straight to the log.
 *
 * `date` is optional because the same sheet composes template items, which
 * belong to no particular day.
 */
export function AddMealDialog({
  open,
  onClose,
  onSubmit,
  date,
  defaultType,
  pending,
  fieldErrors,
  aiEnabled,
  title,
  submitLabel,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (draft: MealDraft) => void;
  /** Omitted when the meal is not being logged against a calendar day. */
  date?: string;
  defaultType: MealType;
  pending: boolean;
  fieldErrors?: FieldErrors;
  /** False when GEMINI_API_KEY isn't set — the estimator hides itself. */
  aiEnabled: boolean;
  title?: string | undefined;
  submitLabel?: string;
}) {
  const t = useTranslations("nutrition");
  const tc = useTranslations("common");
  const tm = useTranslations("macros");
  const tMeals = useTranslations("meals");
  const [draft, setDraft] = useState<MealDraft>({ ...EMPTY, type: defaultType });
  const [query, setQuery] = useState("");
  const [basis, setBasis] = useState<Basis | null>(null);
  const [estimating, startEstimate] = useTransition();
  const [banner, setBanner] = useState<EstimateBanner | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  // Reopening for a different meal slot should start clean. The basis has to go
  // with it: a stale one means the next meal's macros mutate the moment a
  // quantity is typed.
  useEffect(() => {
    if (open) {
      setDraft({ ...EMPTY, type: defaultType });
      setQuery("");
      setBasis(null);
      setBanner(null);
      setEstimateError(null);
    }
  }, [open, defaultType]);

  const set = <K extends keyof MealDraft>(key: K, value: MealDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  /** A hand-typed macro is a correction — it outranks whatever it was scaled from. */
  function setMacro(key: "calories" | "protein" | "carbs" | "fats", value: string) {
    setBasis(null);
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function setQuantity(value: string) {
    setDraft((current) => {
      const next = { ...current, quantity: value };
      if (!basis) return next;

      const grams = Number(value);
      // Blank / 0 / garbage leaves the macros alone. Zeroing them would make
      // clearing the box to retype "300" blink every figure to 0 on the way.
      if (!Number.isFinite(grams) || grams <= 0) return next;

      const scaled = scaleBasis(basis, grams);
      return {
        ...next,
        calories: String(scaled.calories),
        protein: String(scaled.proteinG),
        carbs: String(scaled.carbsG),
        fats: String(scaled.fatsG),
      };
    });
  }

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FOOD_LIBRARY.slice(0, 6);
    return FOOD_LIBRARY.filter((food) => food.name.toLowerCase().includes(q)).slice(0, 8);
  }, [query]);

  const derivedCalories = caloriesFromMacros({
    proteinG: Number(draft.protein) || 0,
    carbsG: Number(draft.carbs) || 0,
    fatsG: Number(draft.fats) || 0,
  });

  const quantityGrams = Number(draft.quantity);
  const scaledNote =
    basis?.kind === "preset" &&
    Number.isFinite(quantityGrams) &&
    quantityGrams > 0 &&
    quantityGrams !== basis.food.servingGrams
      ? t("scaledFrom", { food: basis.food.name, serving: basis.food.serving })
      : undefined;

  function applyPreset(food: FoodPreset) {
    // The default serving comes back as the authored integers, so picking a
    // preset and not touching the quantity shows exactly the published numbers.
    const scaled = scalePreset(food, food.servingGrams);
    setDraft((current) => ({
      ...current,
      name: food.name,
      quantity: String(food.servingGrams),
      calories: String(scaled.calories),
      protein: String(scaled.proteinG),
      carbs: String(scaled.carbsG),
      fats: String(scaled.fatsG),
    }));
    setBasis({ kind: "preset", label: food.name, food });
    setQuery("");
    setBanner(null);
    setEstimateError(null);
  }

  function runEstimate() {
    const food = draft.name.trim();
    const grams = Number(draft.quantity);

    if (!food) {
      setEstimateError(t("nameFoodFirst"));
      return;
    }
    if (!Number.isFinite(grams) || grams <= 0) {
      setEstimateError(t("quantityFirst"));
      return;
    }

    setEstimateError(null);
    startEstimate(async () => {
      const result = await estimateFoodAction(food, grams);
      if (!result.ok) {
        setBanner(null);
        setEstimateError(result.error);
        return;
      }
      // Already scaled to `grams` and already rounded to what the column stores.
      setDraft((current) => ({
        ...current,
        calories: String(result.data.calories),
        protein: String(result.data.proteinG),
        carbs: String(result.data.carbsG),
        fats: String(result.data.fatsG),
      }));
      // Carrying the per-100 g figures means nudging 150 g to 180 g rescales
      // locally instead of spending another call on the free tier.
      setBasis({ kind: "ai", label: result.data.label, per100: result.data.per100g });
      setBanner({
        label: result.data.label,
        confidence: result.data.confidence,
        cached: result.data.cached,
      });
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title ?? t("logAMeal")}
      description={
        date
          ? t("addingTo", { day: formatDateRelative(date).toLowerCase() })
          : t("pickAFood")
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {tc("cancel")}
          </Button>
          <Button onClick={() => onSubmit(draft)} loading={pending}>
            {submitLabel ?? t("saveMeal")}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Quick add from the built-in list */}
        <div>
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchFoods")}
              className="h-11 w-full rounded-xl border border-line bg-ink-850 ps-10 pe-3.5 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
            />
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {matches.map((food) => (
              <button
                key={food.name}
                type="button"
                onClick={() => applyPreset(food)}
                title={food.serving}
                className="group flex items-center gap-1.5 rounded-lg border border-line bg-ink-850 px-2.5 py-1.5 text-left transition-colors hover:border-volt/40 hover:bg-volt/[0.06]"
              >
                <Sparkles
                  className="size-3 text-fg-faint transition-colors group-hover:text-volt"
                  aria-hidden="true"
                />
                <span className="text-[12px] text-fg">{food.name}</span>
                <span className="sf-tabular font-mono text-[10.5px] text-fg-faint">
                  {food.calories}
                </span>
              </button>
            ))}
            {matches.length === 0 && (
              <p className="py-1 text-[12.5px] text-fg-faint">
                {t("noMatch")}
              </p>
            )}
          </div>
        </div>

        <div className="h-px bg-line" />

        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t("mealName")}
            value={draft.name}
            onChange={(event) => set("name", event.target.value)}
            placeholder={t("mealNamePlaceholder")}
            error={fieldErrors?.name}
          />
          <Input
            label={t("quantity")}
            type="number"
            inputMode="decimal"
            min={1}
            value={draft.quantity}
            onChange={(event) => setQuantity(event.target.value)}
            placeholder="200"
            suffix="g"
            className="sf-tabular"
            error={fieldErrors?.quantity_g}
            hint={scaledNote}
          />
        </div>

        {/* AI estimation — only rendered when a key is configured */}
        {aiEnabled && (
          <div className="rounded-xl border border-line bg-ink-850/60 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12.5px] font-medium text-fg-muted">
                {t("dontKnowMacros")}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-9"
                loading={estimating}
                onClick={runEstimate}
                icon={<Wand2 className="size-3.5" aria-hidden="true" />}
              >
                {t("estimate")}
              </Button>
            </div>

            {estimateError ? (
              <p className="mt-2.5 flex items-start gap-1.5 text-[12px] text-critical">
                <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
                {estimateError}
              </p>
            ) : banner ? (
              <p className="mt-2.5 text-[12px] leading-relaxed text-fg-muted">
                <span className="text-fg">{banner.label}</span>
                {banner.confidence < 0.5 && (
                  <span className="text-warn"> {`· ${t("lowConfidence")}`}</span>
                )}
                {banner.cached && <span className="text-fg-faint"> {`· ${t("fromCache")}`}</span>}
                <span className="block text-fg-faint">
                  {t("estimateNote")}
                </span>
              </p>
            ) : (
              <p className="mt-2.5 text-[12px] leading-relaxed text-fg-faint">
                {t("estimateHint")}
              </p>
            )}
          </div>
        )}

        <Select
          label={t("mealSlot")}
          value={draft.type}
          onChange={(event) => set("type", event.target.value as MealType)}
          error={fieldErrors?.type}
        >
          {MEAL_TYPES.map((meal) => (
            <option key={meal.value} value={meal.value}>
              {tMeals(meal.value)}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-3 gap-3">
          <MacroInput
            label={tm("protein")}
            color={CHART_COLORS.protein}
            value={draft.protein}
            onChange={(value) => setMacro("protein", value)}
            error={fieldErrors?.protein_g}
          />
          <MacroInput
            label={tm("carbs")}
            color={CHART_COLORS.carbs}
            value={draft.carbs}
            onChange={(value) => setMacro("carbs", value)}
            error={fieldErrors?.carbs_g}
          />
          <MacroInput
            label={tm("fats")}
            color={CHART_COLORS.fats}
            value={draft.fats}
            onChange={(value) => setMacro("fats", value)}
            error={fieldErrors?.fats_g}
          />
        </div>

        <Input
          label={tm("calories")}
          type="number"
          inputMode="numeric"
          value={draft.calories}
          onChange={(event) => setMacro("calories", event.target.value)}
          placeholder={derivedCalories > 0 ? String(derivedCalories) : "0"}
          suffix="kcal"
          error={fieldErrors?.calories}
          hint={
            derivedCalories > 0
              ? t("caloriesHintDerived", { kcal: derivedCalories })
              : t("caloriesHint")
          }
        />
      </div>
    </Modal>
  );
}

function MacroInput({
  label,
  color,
  value,
  onChange,
  error,
}: {
  label: string;
  color: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const tn = useTranslations("nutrition");
  return (
    <div className="space-y-2">
      <label className="flex items-center gap-1.5 text-[12.5px] font-medium text-fg-muted">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        {label}
      </label>
      <div className="relative">
        <input
          type="number"
          inputMode="decimal"
          min={0}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="0"
          aria-label={tn("gramsAria", { label })}
          className={cn(
            "sf-tabular h-11 w-full rounded-xl border bg-ink-850 ps-3.5 pe-7 text-[15px] text-fg placeholder:text-fg-faint focus:outline-none focus:ring-2 focus:ring-volt/20",
            error ? "border-critical/60" : "border-line hover:border-line-strong focus:border-volt/60",
          )}
        />
        <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-fg-faint">
          g
        </span>
      </div>
    </div>
  );
}
