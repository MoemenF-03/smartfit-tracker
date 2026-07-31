"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, BookmarkPlus, Plus, Trash2 } from "lucide-react";

import { addMeal, deleteMeal } from "@/app/(app)/nutrition/actions";
import { createMealTemplateFromMeal } from "@/app/(app)/nutrition/templates/actions";
import { AddMealDialog, type MealDraft } from "@/components/nutrition/add-meal-dialog";
import { SaveDayDialog } from "@/components/nutrition/save-day-dialog";
import { TemplatePicker } from "@/components/nutrition/template-picker";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatGrams, formatNumber } from "@/lib/format";
import { MEAL_TYPES, type Meal, type MealType, type TemplateWithItems } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";
import { sumBy } from "@/lib/utils";

type OptimisticAction =
  | { kind: "add"; meal: Meal }
  | { kind: "remove"; id: string };

/**
 * The day's meals, grouped into the four slots.
 *
 * Adds and deletes are applied optimistically — the row appears or disappears
 * on the click, and a failed round trip both restores the list and says why.
 */
export function MealsPanel({
  meals,
  date,
  today,
  aiEnabled,
  templates,
}: {
  meals: Meal[];
  date: string;
  /** The cookie-timezone date, so "today" never comes from the browser clock. */
  today: string;
  /** False when GEMINI_API_KEY isn't set — AI affordances hide themselves. */
  aiEnabled: boolean;
  templates: TemplateWithItems[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [optimisticMeals, applyOptimistic] = useOptimistic(
    meals,
    (state: Meal[], action: OptimisticAction) =>
      action.kind === "add"
        ? [...state, action.meal]
        : state.filter((meal) => meal.id !== action.id),
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogType, setDialogType] = useState<MealType>("breakfast");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [confirmTarget, setConfirmTarget] = useState<Meal | null>(null);
  const [saveDayOpen, setSaveDayOpen] = useState(false);

  function openDialog(type: MealType) {
    setFieldErrors(undefined);
    setDialogType(type);
    setDialogOpen(true);
  }

  function handleSubmit(draft: MealDraft) {
    const formData = new FormData();
    formData.set("name", draft.name);
    formData.set("type", draft.type);
    formData.set("calories", draft.calories);
    formData.set("protein_g", draft.protein);
    formData.set("carbs_g", draft.carbs);
    formData.set("fats_g", draft.fats);
    // The raw string, deliberately: Number("") is 0, and 0 g both means the
    // wrong thing and fails the column's `> 0` check. Blank must stay blank all
    // the way to optionalNullableNumber().
    formData.set("quantity_g", draft.quantity);
    formData.set("logged_on", date);

    startTransition(async () => {
      const result = await addMeal(formData);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error("Couldn't log that meal", result.error);
        return;
      }

      setFieldErrors(undefined);
      setDialogOpen(false);
      toast.success("Meal logged", `${draft.name} added to ${draft.type}.`);
      router.refresh();
    });
  }

  function handleDelete(meal: Meal) {
    setConfirmTarget(null);
    startTransition(async () => {
      applyOptimistic({ kind: "remove", id: meal.id });
      const result = await deleteMeal(meal.id);
      if (!result.ok) {
        toast.error("Couldn't delete", result.error);
      } else {
        toast.success("Meal removed", meal.name);
      }
      router.refresh();
    });
  }

  /** Bookmark one row as a reusable single-meal template. */
  function handleBookmark(meal: Meal) {
    startTransition(async () => {
      const result = await createMealTemplateFromMeal(meal.id, meal.name);
      if (!result.ok) {
        toast.error("Couldn't save that meal", result.error);
        return;
      }
      toast.success("Saved as a template", `${meal.name} is in the Templates list.`);
      router.refresh();
    });
  }

  return (
    <>
      <div className="space-y-3">
        <div className="flex items-center justify-end gap-2">
          <TemplatePicker
            templates={templates}
            meals={optimisticMeals}
            date={date}
            today={today}
          />
          {optimisticMeals.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSaveDayOpen(true)}
              icon={<BookmarkPlus className="size-3.5" aria-hidden="true" />}
            >
              Save day
            </Button>
          )}
        </div>

        {MEAL_TYPES.map((slot) => {
          const slotMeals = optimisticMeals.filter((meal) => meal.type === slot.value);
          const slotCalories = sumBy(slotMeals, (meal) => Number(meal.calories));

          return (
            <section key={slot.value} className="sf-card overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
                <div className="flex items-baseline gap-2.5">
                  <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">
                    {slot.label}
                  </h3>
                  {slotMeals.length > 0 && (
                    <span className="sf-tabular font-mono text-[11.5px] text-fg-faint">
                      {formatNumber(slotCalories)} kcal
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openDialog(slot.value)}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-ink-850 px-2.5 text-[12px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
                >
                  <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
                  Add
                </button>
              </div>

              {slotMeals.length === 0 ? (
                <button
                  type="button"
                  onClick={() => openDialog(slot.value)}
                  className="flex w-full items-center gap-2 px-4 py-4 text-left text-[13px] text-fg-faint transition-colors hover:bg-ink-850 hover:text-fg-muted sm:px-5"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Nothing logged for {slot.label.toLowerCase()} yet
                </button>
              ) : (
                <ul className="divide-y divide-line">
                  <AnimatePresence initial={false}>
                    {slotMeals.map((meal) => (
                      <motion.li
                        key={meal.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="group flex items-center gap-3 px-4 py-3 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-medium text-fg">{meal.name}</p>
                          <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                            {/* `== null` first: every row logged before the
                                quantity column existed would otherwise read
                                "0g", which is a claim rather than a blank. */}
                            {meal.quantity_g != null &&
                              `${formatGrams(Number(meal.quantity_g))} · `}
                            {Math.round(Number(meal.protein_g))}P ·{" "}
                            {Math.round(Number(meal.carbs_g))}C ·{" "}
                            {Math.round(Number(meal.fats_g))}F
                          </p>
                        </div>

                        <p className="sf-tabular shrink-0 text-[14px] font-medium text-fg">
                          {formatNumber(Number(meal.calories))}
                          <span className="ml-1 font-mono text-[10.5px] text-fg-faint">kcal</span>
                        </p>

                        <button
                          type="button"
                          onClick={() => handleBookmark(meal)}
                          disabled={pending}
                          aria-label={`Save ${meal.name} as a template`}
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-volt/10 hover:text-volt disabled:pointer-events-none disabled:opacity-40"
                        >
                          <Bookmark className="size-3.5" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmTarget(meal)}
                          aria-label={`Delete ${meal.name}`}
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <AddMealDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
        date={date}
        defaultType={dialogType}
        pending={pending}
        fieldErrors={fieldErrors}
        aiEnabled={aiEnabled}
      />

      <SaveDayDialog
        open={saveDayOpen}
        onClose={() => setSaveDayOpen(false)}
        date={date}
        meals={optimisticMeals}
      />

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && handleDelete(confirmTarget)}
        title="Delete this meal?"
        description={`"${confirmTarget?.name ?? ""}" will be removed from this day's log. This can't be undone.`}
      />
    </>
  );
}
