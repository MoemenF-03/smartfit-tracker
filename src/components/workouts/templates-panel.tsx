"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ClipboardList, Copy, Pencil, Play, Plus, Trash2 } from "lucide-react";

import {
  deleteWorkoutTemplate,
  duplicateWorkoutTemplate,
  saveWorkoutTemplate,
} from "@/app/(app)/workouts/templates/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import {
  TemplateEditorDialog,
  type TemplateDraft,
} from "@/components/workouts/template-editor-dialog";
import { formatDateRelative } from "@/lib/format";
import { templateTargetSetCount } from "@/lib/templates";
import type { TemplateWithExercises } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";

/** How many exercise chips a card shows before it collapses into "+N more". */
const CHIP_LIMIT = 4;

interface Row {
  template: TemplateWithExercises;
  /** A copy that exists only on this client until the refresh lands. */
  pending: boolean;
}

type OptimisticAction =
  | { kind: "remove"; id: string }
  | { kind: "duplicate"; source: TemplateWithExercises };

/**
 * The templates management list.
 *
 * Delete and duplicate are applied optimistically — the card goes or the copy
 * appears on the click — and a failed round trip both restores the list and
 * says why, exactly as meals-panel.tsx does.
 */
export function TemplatesPanel({
  templates,
  knownExercises,
  today,
}: {
  templates: TemplateWithExercises[];
  knownExercises: string[];
  /** The cookie-timezone date, so "Used today" never comes from the browser clock. */
  today: string;
}) {
  const router = useRouter();
  const tw = useTranslations("workouts");
  const tpl = useTranslations("templates");
  const toast = useToast();
  const [pending, startTransition] = useTransition();

  const [rows, applyOptimistic] = useOptimistic(
    templates.map((template) => ({ template, pending: false })),
    (state: Row[], action: OptimisticAction) =>
      action.kind === "remove"
        ? state.filter((row) => row.template.id !== action.id)
        : [
            ...state,
            {
              template: {
                ...action.source,
                // Placeholder identity: the real id only exists once the insert
                // returns, which is why this card renders without actions.
                id: `pending-${action.source.id}`,
                name: `${action.source.name} (copy)`,
                use_count: 0,
                last_used_on: null,
              },
              pending: true,
            },
          ],
  );

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<TemplateWithExercises | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [confirmTarget, setConfirmTarget] = useState<TemplateWithExercises | null>(null);

  function openEditor(template: TemplateWithExercises | null) {
    setFieldErrors(undefined);
    setEditing(template);
    setEditorOpen(true);
  }

  function handleSubmit(draft: TemplateDraft) {
    const id = editing?.id;
    startTransition(async () => {
      const result = await saveWorkoutTemplate(id ? { id, ...draft } : draft);

      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error(tpl("saveFailedTitle"), result.error);
        return;
      }

      setFieldErrors(undefined);
      setEditorOpen(false);
      toast.success(
        id ? tpl("templateUpdated") : tpl("templateSaved"),
        id ? draft.name : tpl("startFromItBody"),
      );
      router.refresh();
    });
  }

  function handleDuplicate(template: TemplateWithExercises) {
    startTransition(async () => {
      applyOptimistic({ kind: "duplicate", source: template });
      const result = await duplicateWorkoutTemplate(template.id);
      if (!result.ok) {
        toast.error(tpl("duplicateFailed"), result.error);
      } else {
        toast.success(tpl("templateDuplicated"), tpl("forkHint", { name: template.name }));
      }
      router.refresh();
    });
  }

  function handleDelete(template: TemplateWithExercises) {
    setConfirmTarget(null);
    startTransition(async () => {
      applyOptimistic({ kind: "remove", id: template.id });
      const result = await deleteWorkoutTemplate(template.id);
      if (!result.ok) {
        toast.error(tpl("deleteFailedShort"), result.error);
      } else {
        toast.success(tpl("templateDeletedShort"), template.name);
      }
      router.refresh();
    });
  }

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={tw("noTemplates")}
          description={tw("noTemplatesBody")}
          action={
            <Button
              onClick={() => openEditor(null)}
              icon={<Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />}
            >
              {tpl("newTemplateShort")}
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
              {tpl("templateCount", { count: rows.length })}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openEditor(null)}
              icon={<Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />}
            >
              {tpl("newTemplateShort")}
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {rows.map((row) => (
              <TemplateCard
                key={row.template.id}
                template={row.template}
                pendingCopy={row.pending}
                today={today}
                busy={pending}
                onEdit={() => openEditor(row.template)}
                onDuplicate={() => handleDuplicate(row.template)}
                onDelete={() => setConfirmTarget(row.template)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      <TemplateEditorDialog
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        onSubmit={handleSubmit}
        pending={pending}
        fieldErrors={fieldErrors}
        initial={editing ? toDraft(editing) : null}
        knownExercises={knownExercises}
        title={editing ? tpl("editTemplate") : tpl("newTemplateShort")}
      />

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && handleDelete(confirmTarget)}
        title={tw("deleteTemplateTitle")}
        // True only because workout_sessions.template_id is `on delete set null`.
        description={tpl("deleteWorkoutTemplateBody", { name: confirmTarget?.name ?? "" })}
      />
    </>
  );
}

function TemplateCard({
  template,
  pendingCopy,
  today,
  busy,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  template: TemplateWithExercises;
  pendingCopy: boolean;
  today: string;
  busy: boolean;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const tw = useTranslations("workouts");
  const tpl = useTranslations("templates");
  const exercises = template.workout_template_exercises ?? [];
  // Shared with buildTemplatePrefill, which decides how many set rows the live
  // session actually creates. A local sum here would drift: it clamps nothing,
  // so a corrupt target_sets renders "NaN sets" and an out-of-range one promises
  // more sets than the session will build.
  const totalSets = templateTargetSetCount(template);

  return (
    <motion.section
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: pendingCopy ? 0.55 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="sf-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-[16px] font-semibold tracking-tight text-fg">
            {template.name}
          </h2>
          <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
            {exercises.length} {exercises.length === 1 ? "exercise" : "exercises"} · {totalSets}{" "}
            sets · {lastUsedLabel(template.last_used_on, today, tpl)}
          </p>
        </div>

        {pendingCopy ? (
          <p className="text-[12px] text-fg-faint">{tw("copying")}</p>
        ) : (
          <div className="flex shrink-0 items-center gap-1.5">
            <ButtonLink
              href={`/workouts/new?template=${template.id}`}
              size="sm"
              icon={<Play className="size-3.5" aria-hidden="true" strokeWidth={2.5} />}
            >
              {tw("start")}
            </ButtonLink>
            <IconAction label={`Edit ${template.name}`} onClick={onEdit} disabled={busy}>
              <Pencil className="size-3.5" aria-hidden="true" />
            </IconAction>
            <IconAction
              label={`Duplicate ${template.name}`}
              onClick={onDuplicate}
              disabled={busy}
            >
              <Copy className="size-3.5" aria-hidden="true" />
            </IconAction>
            <IconAction
              label={tw("deleteTemplateAria", { name: template.name })}
              onClick={onDelete}
              disabled={busy}
              danger
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </IconAction>
          </div>
        )}
      </div>

      {exercises.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {exercises.slice(0, CHIP_LIMIT).map((exercise) => (
            <span
              key={exercise.id}
              className="rounded-lg border border-line bg-ink-850 px-2 py-1 text-[11.5px] text-fg-muted"
            >
              {exercise.name}
            </span>
          ))}
          {exercises.length > CHIP_LIMIT && (
            <span className="px-1 py-1 text-[11.5px] text-fg-faint">
              +{exercises.length - CHIP_LIMIT} more
            </span>
          )}
        </div>
      )}

      {template.notes && (
        <p className="mt-3 text-[12.5px] leading-relaxed text-fg-muted">{template.notes}</p>
      )}
    </motion.section>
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
  return tpl("usedOn", { when: formatDateRelative(lastUsedOn) });
}

function toDraft(template: TemplateWithExercises): TemplateDraft {
  return {
    name: template.name,
    notes: template.notes,
    exercises: (template.workout_template_exercises ?? []).map((exercise) => ({
      name: exercise.name,
      targetSets: Number(exercise.target_sets),
      targetReps: Number(exercise.target_reps),
      targetRestSeconds: Number(exercise.target_rest_seconds),
      // numeric(6,2) arrives as a string from PostgREST.
      targetWeightKg:
        exercise.target_weight_kg === null ? null : Number(exercise.target_weight_kg),
    })),
  };
}
