"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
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
  const tpl = useTranslations("templates");
  const tc = useTranslations("common");
  const tt = useTranslations("toasts");
  const tn = useTranslations("nutrition");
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
        toast.error(tt("saveFailed"), tt(result.error));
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
        toast.error(tt("deleteFailed"), tt(result.error));
      } else {
        toast.success(tt("templateDeleted"), template.name);
      }
      router.refresh();
    });
  }

  function handleApplied(outcome: ApplyOutcome, template: TemplateWithItems) {
    setApplying(null);
    router.refresh();

    if (outcome.inserted === 0) {
      toast.info(tpl("nothingToAdd"), tpl("alreadyLoggedToday", { name: template.name }));
      return;
    }
    toast.success(
      tpl("templateApplied"),
      outcome.mode === "replace"
        ? tpl("replacedSummary", { removed: outcome.replaced, added: outcome.inserted })
        : tpl("addedSummary", { count: outcome.inserted }),
    );
  }

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          icon={BookmarkPlus}
          title={tpl("noTemplates")}
          description={tpl("noTemplatesBodyMeal")}
          action={<ButtonLink href="/nutrition/templates/new">{tpl("newTemplate")}</ButtonLink>}
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
              {rows.length} {rows.length === 1 ? "template" : "templates"}
            </p>
            <ButtonLink href="/nutrition/templates/new" variant="secondary" size="sm">
              {tpl("newTemplateShort")}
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
                          {template.kind === "day" ? tpl("badgeDay") : tpl("badgeMeal")}
                        </span>
                      </div>
                      <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                        {items.length} {items.length === 1 ? "item" : "items"} ·{" "}
                        {formatNumber(totals.calories)} kcal · {Math.round(totals.proteinG)}P ·{" "}
                        {Math.round(totals.carbsG)}C · {Math.round(totals.fatsG)}F
                      </p>
                      <p className="mt-1 text-[11.5px] text-fg-faint">
                        {lastUsedLabel(template.last_used_on, today, tpl)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button size="sm" onClick={() => setApplying(template)} disabled={pending}>
                        {tpl("useForToday")}
                      </Button>
                      <IconAction
                        label={`Rename ${template.name}`}
                        onClick={() => openRename(template)}
                        disabled={pending}
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                      </IconAction>
                      <IconAction
                        label={tn("deleteMealAria", { name: template.name })}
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
        title={tpl("renameTemplate")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRenaming(null)} disabled={pending}>
              {tc("cancel")}
            </Button>
            <Button
              onClick={() => renaming && handleRename(renaming)}
              loading={pending}
            >
              {tc("save")}
            </Button>
          </>
        }
      >
        <Input
          label={tpl("templateName")}
          value={renameValue}
          onChange={(event) => setRenameValue(event.target.value)}
          error={fieldErrors?.name}
        />
      </Modal>

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && handleDelete(confirmTarget)}
        title={tpl("deleteTitle")}
        // True because meals are copied on apply, never linked back to the row.
        description={tpl("deleteMealTemplateBody", { name: confirmTarget?.name ?? "" })}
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

function lastUsedLabel(
  lastUsedOn: string | null,
  today: string,
  tpl: (key: string, values?: Record<string, string>) => string,
): string {
  if (!lastUsedOn) return tpl("neverUsed");
  // Checked against the server's date first: formatDateRelative decides "Today"
  // off the browser clock, which can disagree with the profile timezone.
  if (lastUsedOn === today) return tpl("usedToday");
  return tpl("lastUsedOn", { when: formatDateRelative(lastUsedOn).toLowerCase() });
}
