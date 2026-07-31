"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createMealTemplateFromDate } from "@/app/(app)/nutrition/templates/actions";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { totalsFor } from "@/lib/aggregate";
import { formatDateShort, formatNumber } from "@/lib/format";
import { MEAL_TYPES, type Meal } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";

/**
 * "Save this day as a template."
 *
 * Submits a name, a note and the date — nothing else. The action re-reads that
 * date's meals server-side, so the macros stored are the ones actually logged
 * rather than whatever this screen happens to be holding.
 */
export function SaveDayDialog({
  open,
  onClose,
  date,
  meals,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  /** Preview only. Never submitted — see the module comment. */
  meals: Meal[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();

  useEffect(() => {
    if (!open) return;
    setName(`${formatDateShort(date)} day`);
    setNote("");
    setFieldErrors(undefined);
  }, [open, date]);

  const totals = totalsFor(meals);

  function save() {
    startTransition(async () => {
      const result = await createMealTemplateFromDate(name, note.trim() || null, date);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error("Couldn't save the day", result.error);
        return;
      }

      setFieldErrors(undefined);
      onClose();
      toast.success(
        "Template saved",
        `${meals.length} ${meals.length === 1 ? "item" : "items"} captured — use it from the Templates button.`,
      );
      router.refresh();
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save this day as a template"
      description="Everything logged on this date, ready to drop onto another one."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={save} loading={pending} disabled={meals.length === 0}>
            Save template
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Input
          label="Template name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="High-protein rest day"
          error={fieldErrors?.name}
        />

        <Textarea
          label="Note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          placeholder="Optional — what made this day worth repeating."
        />

        <div className="rounded-xl border border-line bg-ink-850/60 p-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <p className="sf-eyebrow">What gets saved</p>
            <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
              {formatNumber(totals.calories)} kcal · {Math.round(totals.proteinG)}P ·{" "}
              {Math.round(totals.carbsG)}C · {Math.round(totals.fatsG)}F
            </p>
          </div>

          <div className="mt-3 space-y-2.5">
            {MEAL_TYPES.map((slot) => {
              const slotMeals = meals.filter((meal) => meal.type === slot.value);
              if (slotMeals.length === 0) return null;

              return (
                <div key={slot.value}>
                  <p className="text-[12px] font-medium text-fg-muted">{slot.label}</p>
                  <ul className="mt-1 space-y-1">
                    {slotMeals.map((meal) => (
                      <li
                        key={meal.id}
                        className="flex items-baseline justify-between gap-3 text-[12.5px]"
                      >
                        <span className="min-w-0 truncate text-fg-muted">{meal.name}</span>
                        <span className="sf-tabular shrink-0 font-mono text-[11.5px] text-fg-faint">
                          {formatNumber(Number(meal.calories))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Modal>
  );
}
