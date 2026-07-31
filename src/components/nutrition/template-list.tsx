"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkPlus, Pencil, Trash2 } from "lucide-react";

import {
  deleteMealTemplate,
  renameMealTemplate,
  type ApplyOutcome,
} from "@/app/(app)/nutrition/templates/actions";
import { ApplyTemplateDialog } from "@/components/nutrition/apply-template-dialog";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { templateTotals } from "@/lib/aggregate";
import { formatDateRelative, formatNumber } from "@/lib/format";
import type { Meal, TemplateWithItems } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";

/**
 * The templates management list.
 *
 * Delete is applied optimistically — the card goes on the click and a failed
 * round trip both restores the list and says why, exactly as MealsPanel does.
 * Apply deliberately is not: it writes an unknown number of rows and can delete
 * others, so it goes through router.refresh() and lets the server re-render.
 */
export function TemplateList({
  templates,
  today,
  todaysMeals,
}: {
  templates: TemplateWithItems[];
  /** The cookie-timezone date — "Use for today" means the profile's today. */
  today: string;
  /** Already logged on `today`, so the apply dialog can warn about collisions. */
  todaysMeals: Meal[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [rows, applyOptimistic] = useOptimistic(
    templates,
    (state: TemplateWithItems[], removedId: string) =>
      state.filter((template) => template.id !== removedId),
  );

  const [applying, setApplying] = useState<TemplateWithItems | null>(null);
  const [renaming, setRenaming] = useState<TemplateWithItems | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [confirmTarget, setConfirmTarget] = useState<TemplateWithItems | null>(null);

  function openRename(template: TemplateWithItems) {
    setFieldErrors(undefined);
    setRenameValue(template.name);
    setRenaming(template);
  }

  function handleRename(template: TemplateWithItems) {
    startTransition(async () => {
      const result = await renameMealTemplate(template.id, renameValue);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error("Couldn't rename", result.error);
        return;
      }
      setFieldErrors(undefined);
      setRenaming(null);
      router.refresh();
    });
  }

  function handleDelete(template: TemplateWithItems) {
    setConfirmTarget(null);
    startTransition(async () => {
      applyOptimistic(template.id);
      const result = await deleteMealTemplate(template.id);
      if (!result.ok) {
        toast.error("Couldn't delete", result.error);
      } else {
        toast.success("Template deleted", template.name);
      }
      router.refresh();
    });
  }

  function handleApplied(outcome: ApplyOutcome, template: TemplateWithItems) {
    setApplying(null);
    router.refresh();

    if (outcome.inserted === 0) {
      toast.info("Nothing to add", `Every item in ${template.name} was already logged today.`);
      return;
    }
    toast.success(
      "Template applied",
      outcome.mode === "replace"
        ? `${outcome.replaced} removed · ${outcome.inserted} added to today.`
        : `${outcome.inserted} ${outcome.inserted === 1 ? "meal" : "meals"} added to today.`,
    );
  }

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          icon={BookmarkPlus}
          title="No templates yet"
          description="Save a day you were happy with and reuse it in one tap — or build a meal you eat every week."
          action={<ButtonLink href="/nutrition/templates/new">Build a template</ButtonLink>}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
              {rows.length} {rows.length === 1 ? "template" : "templates"}
            </p>
            <ButtonLink href="/nutrition/templates/new" variant="secondary" size="sm">
              New template
            </ButtonLink>
          </div>

          <AnimatePresence initial={false}>
            {rows.map((template) => {
              const items = template.meal_template_items ?? [];
              const totals = templateTotals(items);

              return (
                <motion.section
                  key={template.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="sf-card p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate font-display text-[16px] font-semibold tracking-tight text-fg">
                          {template.name}
                        </h2>
                        <span className="shrink-0 rounded-md border border-line bg-ink-850 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-fg-faint">
                          {template.kind === "day" ? "Full day" : "Meal"}
                        </span>
                      </div>
                      <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                        {items.length} {items.length === 1 ? "item" : "items"} ·{" "}
                        {formatNumber(totals.calories)} kcal · {Math.round(totals.proteinG)}P ·{" "}
                        {Math.round(totals.carbsG)}C · {Math.round(totals.fatsG)}F
                      </p>
                      <p className="mt-1 text-[11.5px] text-fg-faint">
                        {lastUsedLabel(template.last_used_on, today)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button size="sm" onClick={() => setApplying(template)} disabled={pending}>
                        Use for today
                      </Button>
                      <IconAction
                        label={`Rename ${template.name}`}
                        onClick={() => openRename(template)}
                        disabled={pending}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </IconAction>
                      <IconAction
                        label={`Delete ${template.name}`}
                        onClick={() => setConfirmTarget(template)}
                        disabled={pending}
                        danger
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </IconAction>
                    </div>
                  </div>

                  {template.note && (
                    <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">
                      {template.note}
                    </p>
                  )}
                </motion.section>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {applying && (
        <ApplyTemplateDialog
          open
          onClose={() => setApplying(null)}
          template={applying}
          date={today}
          today={today}
          existingMeals={todaysMeals}
          onApplied={handleApplied}
        />
      )}

      <Modal
        open={renaming !== null}
        onClose={() => setRenaming(null)}
        title="Rename template"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              onClick={() => renaming && handleRename(renaming)}
              loading={pending}
            >
              Save
            </Button>
          </>
        }
      >
        <Input
          label="Template name"
          value={renameValue}
          onChange={(event) => setRenameValue(event.target.value)}
          error={fieldErrors?.name}
        />
      </Modal>

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && handleDelete(confirmTarget)}
        title="Delete this template?"
        // True because meals are copied on apply, never linked back to the row.
        description={`“${confirmTarget?.name ?? ""}” will be removed. Meals you already logged from it stay exactly where they are.`}
      />
    </>
  );
}

function IconAction({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={
        danger
          ? "grid size-9 place-items-center rounded-lg border border-line text-fg-faint transition-colors hover:border-critical/35 hover:bg-critical/10 hover:text-critical disabled:pointer-events-none disabled:opacity-40"
          : "grid size-9 place-items-center rounded-lg border border-line text-fg-faint transition-colors hover:border-line-strong hover:bg-ink-800 hover:text-fg disabled:pointer-events-none disabled:opacity-40"
      }
    >
      {children}
    </button>
  );
}

function lastUsedLabel(lastUsedOn: string | null, today: string): string {
  if (!lastUsedOn) return "Never used";
  // Checked against the server's date first: formatDateRelative decides "Today"
  // off the browser clock, which can disagree with the profile timezone.
  if (lastUsedOn === today) return "Used today";
  return `Last used ${formatDateRelative(lastUsedOn).toLowerCase()}`;
}
