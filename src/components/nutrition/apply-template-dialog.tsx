"use client";

import { useEffect, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";

import {
  applyTemplate,
  type ApplyMode,
  type ApplyOutcome,
} from "@/app/(app)/nutrition/templates/actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import { itemsBySlot, templateTotals, totalsFor } from "@/lib/aggregate";
import { formatDateRelative, formatNumber } from "@/lib/format";
import { MEAL_TYPES, type Meal, type MealType, type TemplateWithItems } from "@/lib/types";

/**
 * "today" decided by the server's date, not the browser's.
 *
 * formatDateRelative() reads the device clock, which disagrees with the profile
 * timezone often enough that a dialog about deleting meals must not rely on it.
 */
function dayLabel(date: string, today: string): string {
  return date === today ? "today" : formatDateRelative(date).toLowerCase();
}

/**
 * The one place apply semantics are explained.
 *
 * Everything destructive is spelled out in numbers before it happens: which
 * slots already have food in them, what the day's calories become, and — for
 * Replace — exactly how many logged meals are about to be deleted.
 *
 * It performs the write but reports the outcome upwards rather than announcing
 * it: the caller decides whether an Undo affordance makes sense, and only
 * append can honour one.
 */
export function ApplyTemplateDialog({
  open,
  onClose,
  template,
  date,
  today,
  existingMeals,
  onApplied,
}: {
  open: boolean;
  onClose: () => void;
  template: TemplateWithItems;
  date: string;
  /** The cookie-timezone date, so "today" never comes from the browser clock. */
  today: string;
  /** What is already logged on `date` — drives the collision notes and Replace. */
  existingMeals: Meal[];
  onApplied: (outcome: ApplyOutcome, template: TemplateWithItems) => void;
}) {
  const tpl = useTranslations("templates");
  const tc = useTranslations("common");
  const tn = useTranslations("nutrition");
  const toast = useToast();
  const tt = useTranslations("toasts");
  const [pending, startTransition] = useTransition();

  const [mode, setMode] = useState<ApplyMode>("append");
  const [slot, setSlot] = useState<MealType>("breakfast");
  const [confirmReplace, setConfirmReplace] = useState(false);

  const items = template.meal_template_items ?? [];
  const isDay = template.kind === "day";
  const dayHasMeals = existingMeals.length > 0;

  // Replace is offered only where it can mean something, and it resets to the
  // non-destructive choice on every open — a mode that persists across dialogs
  // is how someone wipes a day they never meant to touch.
  const canReplace = isDay && dayHasMeals;

  useEffect(() => {
    if (!open) return;
    setMode("append");
    setSlot(template.meal_template_items?.[0]?.type ?? "breakfast");
    setConfirmReplace(false);
  }, [open, template]);

  const templateSum = templateTotals(items);
  const dayNow = totalsFor(existingMeals);
  const dayAfter =
    mode === "replace" ? templateSum.calories : dayNow.calories + templateSum.calories;

  const grouped = itemsBySlot(items);

  function run(chosen: ApplyMode) {
    setConfirmReplace(false);
    startTransition(async () => {
      const result = await applyTemplate({
        templateId: template.id,
        dateParam: date,
        mode: chosen,
        slotOverride: isDay ? undefined : slot,
      });

      if (!result.ok) {
        toast.error(tt("applyFailed"), tt(result.error));
        return;
      }
      if (!result.data) {
        toast.error(tpl("applyFailedTitle"), tpl("applyFailedBody"));
        return;
      }

      // Closing is the caller's job — it is the one deciding what replaces this
      // dialog (an Undo strip, a toast, a refresh), so it owns the dismissal.
      onApplied(result.data, template);
    });
  }

  const footerLabel =
    mode === "replace"
      ? tpl("replaceCount", { count: existingMeals.length })
      : tpl("addCount", { count: items.length });

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={template.name}
        description={tpl("applyingTo", { day: dayLabel(date, today) })}
        footer={
          <>
            <Button variant="ghost" onClick={onClose} disabled={pending}>
              {tc("cancel")}
            </Button>
            <Button
              variant={mode === "replace" ? "danger" : "primary"}
              onClick={() => (mode === "replace" ? setConfirmReplace(true) : run("append"))}
              loading={pending}
              disabled={items.length === 0}
            >
              {footerLabel}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {canReplace && (
            <div className="space-y-2">
              <p className="sf-eyebrow">How</p>
              <Segmented
                options={[
                  { value: "append" as ApplyMode, label: tpl("appendMode") },
                  { value: "replace" as ApplyMode, label: tpl("replaceMode") },
                ]}
                value={mode}
                onChange={setMode}
                ariaLabel={tpl("applyModeAria")}
              />
            </div>
          )}

          {!isDay && (
            <Select
              label={tn("mealSlot")}
              value={slot}
              onChange={(event) => setSlot(event.target.value as MealType)}
              hint={tpl("slotHint")}
            >
              {MEAL_TYPES.map((meal) => (
                <option key={meal.value} value={meal.value}>
                  {meal.label}
                </option>
              ))}
            </Select>
          )}

          <div className="space-y-3">
            {MEAL_TYPES.map((meal) => {
              // A day template keeps every item in the slot it was saved under;
              // a single-meal template previews under whatever the Select says,
              // which is where the action will actually put it.
              const rows = isDay
                ? (grouped.get(meal.value) ?? [])
                : meal.value === slot
                  ? items
                  : [];
              if (rows.length === 0) return null;

              const slotCalories = rows.reduce((sum, item) => sum + Number(item.calories), 0);
              const alreadyThere = existingMeals.filter((m) => m.type === meal.value).length;

              return (
                <section key={meal.value} className="rounded-xl border border-line bg-ink-850/60 p-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[13px] font-medium text-fg">{meal.label}</h3>
                    <span className="sf-tabular font-mono text-[11.5px] text-fg-faint">
                      {formatNumber(slotCalories)} kcal
                    </span>
                  </div>

                  <ul className="mt-2 space-y-1">
                    {rows.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-baseline justify-between gap-3 text-[12.5px]"
                      >
                        <span className="min-w-0 truncate text-fg-muted"><bdi>{item.name}</bdi></span>
                        <span className="sf-tabular shrink-0 font-mono text-[11.5px] text-fg-faint">
                          {formatNumber(Number(item.calories))}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {alreadyThere > 0 && mode === "append" && (
                    <p className="mt-2 text-[11.5px] text-warn">
                      {meal.label} already has {alreadyThere}{" "}
                      {alreadyThere === 1 ? "meal" : "meals"} — this adds {rows.length} more.
                    </p>
                  )}
                </section>
              );
            })}
          </div>

          {items.length === 0 ? (
            <p className="flex items-start gap-2 text-[12.5px] text-critical">
              <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden="true" />
              {tpl("noItemsLeft")}
            </p>
          ) : (
            <p className="sf-tabular text-[12.5px] leading-relaxed text-fg-muted">
              {tn.rich("dayGoesFrom", {
                from: formatNumber(dayNow.calories),
                to: formatNumber(dayAfter),
                a: (chunks) => <span className="font-medium text-fg">{chunks}</span>,
                b: (chunks) => <span className="font-medium text-fg">{chunks}</span>,
              })}
              {mode === "append" && dayHasMeals && (
                <span className="block text-fg-faint">
                  {tpl("duplicateSkipped")}
                </span>
              )}
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmReplace}
        onClose={() => setConfirmReplace(false)}
        onConfirm={() => run("replace")}
        loading={pending}
        title={tpl("replaceEverything")}
        // Named counts, and no softening: Undo is offered for append only,
        // because the deleted rows cannot be brought back.
        description={`This deletes the ${existingMeals.length} ${
          existingMeals.length === 1 ? "meal" : "meals"
        } already logged for ${dayLabel(date, today)} and replaces ${
          existingMeals.length === 1 ? "it" : "them"
        } with the ${items.length} in “${template.name}”. Deleted meals cannot be recovered.`}
        confirmLabel={tpl("replaceConfirm")}
      />
    </>
  );
}
