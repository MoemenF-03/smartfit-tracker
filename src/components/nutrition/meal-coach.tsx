"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CircleAlert, Plus, Sparkles } from "lucide-react";

import { addMeal } from "@/app/(app)/nutrition/actions";
import { suggestMealsAction } from "@/app/(app)/nutrition/ai-actions";
import type { MealSuggestion } from "@/lib/ai/coach";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { formatNumber } from "@/lib/format";
import { MEAL_TYPES, type MealType } from "@/lib/types";

const SLOTS = MEAL_TYPES.map((m) => ({ value: m.value, label: m.label }));

/**
 * Meal suggestions that fit what's left of the day's budget.
 *
 * The remaining macros are computed server-side from the database — this
 * component sends only the meal slot and the date, so there's nothing here that
 * could be tampered with to produce a nonsense plan.
 */
export function MealCoach({ date, defaultSlot }: { date: string; defaultSlot: MealType }) {
  const router = useRouter();
  const toast = useToast();
  const [slot, setSlot] = useState<MealType>(defaultSlot);
  const [suggestions, setSuggestions] = useState<MealSuggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [thinking, startThinking] = useTransition();
  const [saving, startSaving] = useTransition();

  function run() {
    setError(null);
    startThinking(async () => {
      const result = await suggestMealsAction(slot, date);
      if (!result.ok) {
        setSuggestions(null);
        setError(result.error);
        return;
      }
      setSuggestions(result.data);
    });
  }

  function logSuggestion(suggestion: MealSuggestion) {
    const form = new FormData();
    form.set("name", suggestion.name);
    form.set("type", slot);
    form.set("calories", String(suggestion.calories));
    form.set("protein_g", String(suggestion.proteinG));
    form.set("carbs_g", String(suggestion.carbsG));
    form.set("fats_g", String(suggestion.fatsG));
    form.set("logged_on", date);

    startSaving(async () => {
      const result = await addMeal(form);
      if (!result.ok) {
        toast.error("Couldn't log that", result.error);
        return;
      }
      toast.success("Meal logged", `${suggestion.name} added to ${slot}.`);
      setSuggestions((current) => current?.filter((s) => s.name !== suggestion.name) ?? null);
      router.refresh();
    });
  }

  return (
    <section className="sf-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">Coach</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            What should I eat?
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
            Three options that fit what&apos;s left of today&apos;s macros.
          </p>
        </div>
        <Segmented
          options={SLOTS}
          value={slot}
          onChange={setSlot}
          size="sm"
          ariaLabel="Meal slot to plan"
        />
      </div>

      <Button
        onClick={run}
        loading={thinking}
        variant="secondary"
        fullWidth
        className="mt-4"
        icon={<Sparkles className="size-4" aria-hidden="true" />}
      >
        {suggestions ? "Suggest again" : "Suggest meals"}
      </Button>

      {error && (
        <p className="mt-3 flex items-start gap-1.5 text-[12.5px] text-critical">
          <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      <AnimatePresence initial={false}>
        {suggestions && suggestions.length > 0 && (
          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="mt-4 space-y-2"
          >
            {suggestions.map((suggestion) => (
              <motion.li
                key={suggestion.name}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-xl border border-line bg-ink-850 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-medium text-fg">{suggestion.name}</p>
                    <p className="mt-1 text-[12px] leading-relaxed text-fg-muted">
                      {suggestion.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => logSuggestion(suggestion)}
                    disabled={saving}
                    aria-label={`Log ${suggestion.name}`}
                    className="grid size-8 shrink-0 place-items-center rounded-lg border border-line-strong bg-ink-900 text-fg-muted transition-colors hover:border-volt/40 hover:text-volt disabled:opacity-40"
                  >
                    <Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />
                  </button>
                </div>
                <p className="sf-tabular mt-2.5 border-t border-line pt-2.5 font-mono text-[11px] text-fg-faint">
                  {formatNumber(suggestion.calories)} kcal · {suggestion.proteinG}P ·{" "}
                  {suggestion.carbsG}C · {suggestion.fatsG}F
                </p>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      {suggestions && (
        <p className="mt-3 text-[11.5px] leading-relaxed text-fg-faint">
          Suggested macros are estimates. Adjust after logging if you weigh things out.
        </p>
      )}
    </section>
  );
}
