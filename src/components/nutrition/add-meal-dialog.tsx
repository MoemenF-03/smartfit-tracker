"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { CHART_COLORS } from "@/components/charts/chart-core";
import { caloriesFromMacros } from "@/lib/fitness";
import { FOOD_LIBRARY, type FoodPreset } from "@/lib/reference-data";
import { MEAL_TYPES, type MealType } from "@/lib/types";
import { formatDateRelative } from "@/lib/format";
import type { FieldErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";

interface Draft {
  name: string;
  type: MealType;
  calories: string;
  protein: string;
  carbs: string;
  fats: string;
}

const EMPTY: Draft = { name: "", type: "breakfast", calories: "", protein: "", carbs: "", fats: "" };

/**
 * Add-meal sheet.
 *
 * Two ways in: pick from the built-in food list, or type the numbers. Either
 * way the values land in the same editable fields — the presets are a starting
 * point, never a locked record.
 */
export function AddMealDialog({
  open,
  onClose,
  onSubmit,
  date,
  defaultType,
  pending,
  fieldErrors,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (draft: Draft) => void;
  date: string;
  defaultType: MealType;
  pending: boolean;
  fieldErrors?: FieldErrors;
}) {
  const [draft, setDraft] = useState<Draft>({ ...EMPTY, type: defaultType });
  const [query, setQuery] = useState("");

  // Reopening for a different meal slot should start clean.
  useEffect(() => {
    if (open) {
      setDraft({ ...EMPTY, type: defaultType });
      setQuery("");
    }
  }, [open, defaultType]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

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

  function applyPreset(food: FoodPreset) {
    setDraft((current) => ({
      ...current,
      name: food.name,
      calories: String(food.calories),
      protein: String(food.protein),
      carbs: String(food.carbs),
      fats: String(food.fats),
    }));
    setQuery("");
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log a meal"
      description={`Adding to ${formatDateRelative(date).toLowerCase()}.`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => onSubmit(draft)} loading={pending}>
            Save meal
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Quick add */}
        <div>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-fg-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search the food list — chicken, oats, whey…"
              aria-label="Search foods"
              className="h-11 w-full rounded-xl border border-line bg-ink-850 pl-10 pr-3.5 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
            />
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {matches.map((food) => (
              <button
                key={food.name}
                type="button"
                onClick={() => applyPreset(food)}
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
                Nothing matched — type the macros below instead.
              </p>
            )}
          </div>
        </div>

        <div className="h-px bg-line" />

        <Input
          label="Meal name"
          value={draft.name}
          onChange={(event) => set("name", event.target.value)}
          placeholder="Chicken, rice and broccoli"
          error={fieldErrors?.name}
        />

        <Select
          label="Meal slot"
          value={draft.type}
          onChange={(event) => set("type", event.target.value as MealType)}
          error={fieldErrors?.type}
        >
          {MEAL_TYPES.map((meal) => (
            <option key={meal.value} value={meal.value}>
              {meal.label}
            </option>
          ))}
        </Select>

        <div className="grid grid-cols-3 gap-3">
          <MacroInput
            label="Protein"
            color={CHART_COLORS.protein}
            value={draft.protein}
            onChange={(value) => set("protein", value)}
            error={fieldErrors?.protein_g}
          />
          <MacroInput
            label="Carbs"
            color={CHART_COLORS.carbs}
            value={draft.carbs}
            onChange={(value) => set("carbs", value)}
            error={fieldErrors?.carbs_g}
          />
          <MacroInput
            label="Fats"
            color={CHART_COLORS.fats}
            value={draft.fats}
            onChange={(value) => set("fats", value)}
            error={fieldErrors?.fats_g}
          />
        </div>

        <Input
          label="Calories"
          type="number"
          inputMode="numeric"
          value={draft.calories}
          onChange={(event) => set("calories", event.target.value)}
          placeholder={derivedCalories > 0 ? String(derivedCalories) : "0"}
          suffix="kcal"
          error={fieldErrors?.calories}
          hint={
            derivedCalories > 0
              ? `Leave blank to use ${derivedCalories} kcal, calculated from the macros above.`
              : "Leave blank and we'll calculate it from the macros."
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
          aria-label={`${label} in grams`}
          className={cn(
            "sf-tabular h-11 w-full rounded-xl border bg-ink-850 pl-3.5 pr-7 text-[15px] text-fg placeholder:text-fg-faint focus:outline-none focus:ring-2 focus:ring-volt/20",
            error ? "border-critical/60" : "border-line hover:border-line-strong focus:border-volt/60",
          )}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-fg-faint">
          g
        </span>
      </div>
    </div>
  );
}
