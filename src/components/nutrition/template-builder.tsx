"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Plus, Trash2, UtensilsCrossed } from "lucide-react";

import {
  createMealTemplate,
  type MealTemplateItemInput,
} from "@/app/(app)/nutrition/templates/actions";
import { AddMealDialog, type MealDraft } from "@/components/nutrition/add-meal-dialog";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { templateTotals } from "@/lib/aggregate";
import { caloriesFromMacros } from "@/lib/fitness";
import { formatNumber } from "@/lib/format";
import {
  MEAL_TEMPLATE_KINDS,
  MEAL_TYPES,
  type MealTemplateItem,
  type MealTemplateKind,
  type MealType,
} from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";

/** Mirrors the server action's cap, so the Add button dims before a save fails. */
const MAX_ITEMS = 20;

let counter = 0;
const uid = () => `item-${counter++}`;

/**
 * One row of the draft.
 *
 * Numbers, not the dialog's raw strings: the payload is typed `number` and
 * parsing once at the point of entry means the totals bar and the submitted
 * values can never disagree.
 */
interface DraftItem extends MealTemplateItemInput {
  /** Client-only identity. Nothing here exists in the database until Save. */
  key: string;
}

/**
 * templateTotals() is the single place a template's numbers are summed, so the
 * builder borrows it rather than growing a second adder that could round
 * differently. Draft rows have no database identity yet — these fields exist
 * only to satisfy the row type and are never read.
 */
const NO_ROW_IDENTITY = { id: "", template_id: "", user_id: "", created_at: "" } as const;

function asRow(item: DraftItem, index: number): MealTemplateItem {
  return {
    ...NO_ROW_IDENTITY,
    name: item.name,
    type: item.type,
    calories: item.calories,
    protein_g: item.proteinG,
    carbs_g: item.carbsG,
    fats_g: item.fatsG,
    quantity_g: item.quantityG,
    position: index,
  };
}

/** Blank stays blank: 0 g and "didn't weigh it" are different facts. */
function toNullableGrams(raw: string): number | null {
  const parsed = Number(raw);
  return raw.trim() !== "" && Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function toNumber(raw: string): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function itemFromDraft(draft: MealDraft): DraftItem {
  const proteinG = toNumber(draft.protein);
  const carbsG = toNumber(draft.carbs);
  const fatsG = toNumber(draft.fats);
  const typed = toNumber(draft.calories);

  return {
    key: uid(),
    name: draft.name.trim(),
    type: draft.type,
    // Same contract as addMeal: a blank calorie box means "work it out from the
    // macros", and the dialog's own hint promises exactly that.
    calories: typed > 0 ? typed : caloriesFromMacros({ proteinG, carbsG, fatsG }),
    proteinG,
    carbsG,
    fatsG,
    quantityG: toNullableGrams(draft.quantity),
  };
}

/**
 * The meal / full-day template builder.
 *
 * Structurally the same bet as LiveSession: nothing reaches the database until
 * Save, so an abandoned draft leaves no rows behind and there is no half-built
 * template to clean up.
 */
export function TemplateBuilder({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const tpl = useTranslations("templates");
  const tw = useTranslations("workouts");
  const tt = useTranslations("toasts");
  const tMeals = useTranslations("meals");
  const tn = useTranslations("nutrition");
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [kind, setKind] = useState<MealTemplateKind>("meal");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);

  const [dialogSlot, setDialogSlot] = useState<MealType | null>(null);
  // Two error surfaces, deliberately separate: both the template and its items
  // have a field called `name`, and one shared bag would light up the wrong one.
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [itemErrors, setItemErrors] = useState<FieldErrors>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const totals = useMemo(() => templateTotals(items.map(asRow)), [items]);

  const singleMeal = kind === "meal";
  const atCapacity = items.length >= (singleMeal ? 1 : MAX_ITEMS);

  /**
   * A single-meal template is one item by definition. Trimming on the switch is
   * kinder than letting Save fail: the server would silently collapse the extras
   * into one slot, which is not what "single meal" means.
   */
  function changeKind(next: MealTemplateKind) {
    setKind(next);
    if (next === "meal" && items.length > 1) {
      setItems((current) => current.slice(0, 1));
      toast.info(tpl("trimmedToOne"), tpl("trimmedToOneBody"));
    }
  }

  function handleAdd(draft: MealDraft) {
    const item = itemFromDraft(draft);
    if (!item.name) {
      setItemErrors({ name: tpl("itemNameRequired") });
      return;
    }

    setItemErrors(undefined);
    setItems((current) => [...current, item]);
    setDialogSlot(null);
  }

  function removeItem(key: string) {
    setItems((current) => current.filter((item) => item.key !== key));
  }

  function save() {
    if (items.length === 0) {
      toast.error(tpl("nothingToSave"), tpl("nothingToSaveBody"));
      return;
    }

    startTransition(async () => {
      const result = await createMealTemplate({
        name,
        kind,
        note: note.trim() ? note.trim() : null,
        // The client-only `key` is dropped here, and position comes from the
        // array order rather than anything the draft carries.
        items: items.map(
          (item): MealTemplateItemInput => ({
            name: item.name,
            type: item.type,
            calories: item.calories,
            proteinG: item.proteinG,
            carbsG: item.carbsG,
            fatsG: item.fatsG,
            quantityG: item.quantityG,
          }),
        ),
      });

      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        // Item-level keys (`item-2-calories`) have nowhere to render — the
        // builder has no per-item edit UI — so the first one is promoted into
        // the toast rather than failing silently behind "check the fields".
        const itemProblem = Object.entries(result.fieldErrors ?? {}).find(([key]) =>
          key.startsWith("item-"),
        );
        toast.error(tpl("saveFailedTitle"), itemProblem?.[1] ?? result.error);
        return;
      }

      setFieldErrors(undefined);
      toast.success(tt("templateSaved"), `${name.trim()} is ready to use.`);
      router.push("/nutrition/templates");
    });
  }

  // In single-meal mode the one section follows the item's own slot, so the
  // header keeps telling the truth after the dialog's slot Select is used.
  const slots: MealType[] = singleMeal
    ? [items[0]?.type ?? "breakfast"]
    : MEAL_TYPES.map((slot) => slot.value);

  return (
    <div className="space-y-4 pb-32 lg:pb-24">
      <section className="sf-card space-y-4 p-5 sm:p-6">
        <div className="space-y-2">
          <p className="sf-eyebrow">{tpl("kind")}</p>
          <Segmented
            options={MEAL_TEMPLATE_KINDS.map((k) => ({ value: k.value, label: tMeals(k.labelKey) }))}
            value={kind}
            onChange={changeKind}
            ariaLabel={tpl("kindAria")}
          />
          <p className="text-[12.5px] leading-relaxed text-fg-faint">
            {singleMeal
              ? tpl("mealKindNote")
              : tpl("dayKindNote")}
          </p>
        </div>

        <Input
          label={tpl("templateName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={singleMeal ? tpl("mealNamePlaceholderSingle") : tpl("mealNamePlaceholderDay")}
          error={fieldErrors?.name}
        />

        <Textarea
          label={tpl("note")}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          placeholder={tpl("builderNotesPlaceholder")}
          hint={tpl("noteHint")}
        />
      </section>

      {slots.map((slot) => {
        const label = MEAL_TYPES.find((meal) => meal.value === slot)?.label ?? "Meal";
        const slotItems = singleMeal ? items : items.filter((item) => item.type === slot);
        const slotCalories = slotItems.reduce((sum, item) => sum + item.calories, 0);

        return (
          <section key={slot} className="sf-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
              <div className="flex items-baseline gap-2.5">
                <h3 className="font-display text-[15px] font-semibold tracking-tight text-fg">
                  {singleMeal ? tpl("theMeal") : label}
                </h3>
                {slotItems.length > 0 && (
                  <span className="sf-tabular font-mono text-[11.5px] text-fg-faint">
                    {formatNumber(slotCalories)} kcal
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDialogSlot(slot)}
                disabled={atCapacity}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-ink-850 px-2.5 text-[12px] font-medium text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:pointer-events-none disabled:opacity-40"
              >
                <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
                Add
              </button>
            </div>

            {slotItems.length === 0 ? (
              <button
                type="button"
                onClick={() => setDialogSlot(slot)}
                disabled={atCapacity}
                className="flex w-full items-center gap-2 px-4 py-4 text-left text-[13px] text-fg-faint transition-colors hover:bg-ink-850 hover:text-fg-muted disabled:pointer-events-none disabled:opacity-40 sm:px-5"
              >
                <Plus className="size-3.5" aria-hidden="true" />
                {singleMeal
                  ? tpl("addTheFood")
                  : tpl("nothingInSlot", { slot: label.toLowerCase() })}
              </button>
            ) : (
              <ul className="divide-y divide-line">
                <AnimatePresence initial={false}>
                  {slotItems.map((item) => (
                    <motion.li
                      key={item.key}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-3 px-4 py-3 sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-fg">{item.name}</p>
                        <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                          {item.quantityG !== null && `${Math.round(item.quantityG)}g · `}
                          {Math.round(item.proteinG)}P · {Math.round(item.carbsG)}C ·{" "}
                          {Math.round(item.fatsG)}F
                        </p>
                      </div>

                      <p className="sf-tabular shrink-0 text-[14px] font-medium text-fg">
                        {formatNumber(item.calories)}
                        <span className="ml-1 font-mono text-[10.5px] text-fg-faint">kcal</span>
                      </p>

                      <button
                        type="button"
                        onClick={() => removeItem(item.key)}
                        aria-label={tn("removeItemAria", { name: item.name })}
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

      {items.length === 0 && (
        <p className="flex items-start gap-2 px-1 text-[12.5px] leading-relaxed text-fg-faint">
          <UtensilsCrossed className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {tpl("draftWarning")}
        </p>
      )}

      {/* Sticky action bar — same wrapper geometry as the live workout screen. */}
      <div
        className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-ink-950/92 px-4 py-3 backdrop-blur-xl lg:bottom-0 lg:start-[248px] lg:px-10"
        style={{ paddingBottom: "calc(0.75rem + var(--sf-safe-bottom))" }}
      >
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="flex flex-1 flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="sf-tabular sf-metric text-[17px] text-fg">
              {formatNumber(totals.calories)}
              <span className="ml-1 font-mono text-[10.5px] font-normal text-fg-faint">kcal</span>
            </span>
            <span className="sf-tabular font-mono text-[12px] text-fg-faint">
              {Math.round(totals.proteinG)}P · {Math.round(totals.carbsG)}C ·{" "}
              {Math.round(totals.fatsG)}F · {items.length}{" "}
              {items.length === 1 ? "item" : "items"}
            </span>
          </div>

          <div className="ml-auto flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={pending}>
              {tw("discard")}
            </Button>
            <Button
              onClick={save}
              loading={pending}
              disabled={items.length === 0}
              icon={<Check className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              {tpl("saveTemplate")}
            </Button>
          </div>
        </div>
      </div>

      <AddMealDialog
        open={dialogSlot !== null}
        onClose={() => setDialogSlot(null)}
        onSubmit={handleAdd}
        defaultType={dialogSlot ?? "breakfast"}
        pending={false}
        fieldErrors={itemErrors}
        aiEnabled={aiEnabled}
        title={tpl("addToTemplate")}
        submitLabel={tpl("addItem")}
      />

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => router.push("/nutrition/templates")}
        title={tpl("discardTemplate")}
        description={tpl("discardTemplateBody")}
        confirmLabel={tw("discard")}
      />
    </div>
  );
}
