"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkPlus, LayoutTemplate, Undo2, X } from "lucide-react";

import { undoApply, type ApplyOutcome } from "@/app/(app)/nutrition/templates/actions";
import { ApplyTemplateDialog } from "@/components/nutrition/apply-template-dialog";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { templateTotals } from "@/lib/aggregate";
import { formatNumber } from "@/lib/format";
import type { Meal, TemplateWithItems } from "@/lib/types";

/** How long the Undo strip stays on screen. Long enough to read the toast copy. */
const UNDO_WINDOW_MS = 10_000;

interface UndoState {
  mealIds: string[];
  label: string;
}

/**
 * The Templates entry point in the nutrition day header.
 *
 * Also owns the aftermath of an apply. Undo is rendered as its own strip rather
 * than inside a toast because the shared toast carries no action slot — and
 * because the offer must be visible for a fixed ten seconds, which a toast that
 * dismisses itself at 3.8 s cannot promise.
 */
export function TemplatePicker({
  templates,
  meals,
  date,
  today,
}: {
  templates: TemplateWithItems[];
  /** What is already logged on `date` — the apply dialog needs it for collisions. */
  meals: Meal[];
  date: string;
  /** The cookie-timezone date, so "today" never comes from the browser clock. */
  today: string;
}) {
  const router = useRouter();
  const tpl = useTranslations("templates");
  const tt = useTranslations("toasts");
  const toast = useToast();
  const [undoing, startUndo] = useTransition();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [applying, setApplying] = useState<TemplateWithItems | null>(null);
  const [undo, setUndo] = useState<UndoState | null>(null);
  const undoTimer = useRef<number | null>(null);

  const clearUndoTimer = useCallback(() => {
    if (undoTimer.current !== null) {
      window.clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
  }, []);

  // A pending timer outliving the component would setState on nothing.
  useEffect(() => clearUndoTimer, [clearUndoTimer]);

  function handleApplied(outcome: ApplyOutcome, template: TemplateWithItems) {
    setApplying(null);
    router.refresh();

    if (outcome.inserted === 0) {
      toast.info(
        tpl("nothingToAdd"),
        outcome.skipped > 0
          ? tpl("alreadyLogged", { name: template.name })
          : tpl("addedNothing", { name: template.name }),
      );
      return;
    }

    const kcal = formatNumber(templateTotals(template.meal_template_items ?? []).calories);

    if (outcome.mode === "replace") {
      // No Undo offered: the meals it deleted are gone, and re-posting them from
      // here would be client-held macros written back as truth.
      toast.success(
        tpl("dayReplaced"),
        tpl("replacedFrom", { removed: outcome.replaced, added: outcome.inserted, name: template.name }),
      );
      return;
    }

    clearUndoTimer();
    setUndo({
      mealIds: outcome.insertedIds,
      label:
        outcome.skipped > 0
          ? tpl("partialApply", { added: outcome.inserted, skipped: outcome.skipped })
          : tpl("applySummary", { count: outcome.inserted, kcal }),
    });
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_WINDOW_MS);
  }

  function runUndo(state: UndoState) {
    clearUndoTimer();
    startUndo(async () => {
      const result = await undoApply(state.mealIds);
      setUndo(null);
      if (!result.ok) {
        toast.error(tt("undoFailed"), tt(result.error));
      } else {
        toast.success(tt("undone"), tpl("undoneBody"));
      }
      router.refresh();
    });
  }

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setPickerOpen(true)}
        icon={<LayoutTemplate className="size-3.5" aria-hidden="true" />}
      >
        {tpl("title")}
      </Button>

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={tpl("useATemplate")}
        description={tpl("useATemplateBody")}
      >
        <div className="space-y-3">
          {templates.length === 0 ? (
            <p className="text-[13px] leading-relaxed text-fg-muted">
            {tpl("noneYetBody")}
          </p>
          ) : (
            <ul className="space-y-2">
              {templates.map((template) => {
                const items = template.meal_template_items ?? [];
                const totals = templateTotals(items);

                return (
                  <li
                    key={template.id}
                    className="flex items-center gap-3 rounded-xl border border-line bg-ink-850/60 p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-fg">{template.name}</p>
                      <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                        {template.kind === "day" ? tpl("badgeDay") : tpl("badgeSingleMeal")} ·{" "}
                        {tpl("itemCount", { count: items.length })} ·{" "}
                        {formatNumber(totals.calories)}{" "}
                        kcal
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setPickerOpen(false);
                        setApplying(template);
                      }}
                    >
                      Use
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-3 text-[12.5px]">
            <Link
              href="/nutrition/templates/new"
              className="inline-flex items-center gap-1.5 font-medium text-volt transition-opacity hover:opacity-80"
            >
              <BookmarkPlus className="size-3.5" aria-hidden="true" />
              {tpl("buildNewOne")}
            </Link>
            <Link
              href="/nutrition/templates"
              className="text-fg-muted transition-colors hover:text-fg"
            >
              {tpl("manageTemplates")}
            </Link>
          </div>
        </div>
      </Modal>

      {applying && (
        <ApplyTemplateDialog
          open
          onClose={() => setApplying(null)}
          template={applying}
          date={date}
          today={today}
          existingMeals={meals}
          onApplied={handleApplied}
        />
      )}

      {/* Undo strip. Sits below the toast stack's z-[70] on purpose — a toast is
          transient and belongs on top; this one waits its full ten seconds. */}
      <AnimatePresence>
        {undo && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className="fixed inset-x-4 bottom-[calc(5.5rem+var(--sf-safe-bottom))] z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-line-strong bg-ink-850/95 p-3.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:inset-x-auto sm:bottom-6 sm:start-6 sm:mx-0"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-medium leading-snug text-fg">{tpl("applied")}</p>
              <p className="sf-tabular mt-0.5 font-mono text-[11.5px] text-fg-faint">
                {undo.label}
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              loading={undoing}
              onClick={() => runUndo(undo)}
              icon={<Undo2 className="size-3.5" aria-hidden="true" />}
            >
              {tpl("undo")}
            </Button>
            <button
              type="button"
              onClick={() => {
                clearUndoTimer();
                setUndo(null);
              }}
              aria-label={tpl("dismiss")}
              className="rounded-md p-0.5 text-fg-faint transition-colors hover:text-fg"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
