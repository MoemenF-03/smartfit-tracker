"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { SetInput } from "@/components/workouts/set-input";
import { mergeExercisePool } from "@/lib/exercise-key";
import type { FieldErrors } from "@/lib/validation";

/** One exercise as the editor hands it back — numbers, already parsed. */
export interface TemplateExerciseDraft {
  name: string;
  targetSets: number;
  targetReps: number;
  targetRestSeconds: number;
  /** Null, never 0: "no seed weight" and "zero kilos" are different claims. */
  targetWeightKg: number | null;
}

/**
 * What onSubmit receives. Structurally the create half of the server action's
 * WorkoutTemplatePayload, but declared here so this component never imports the
 * action module — it is a controlled dialog and performs no I/O.
 */
export interface TemplateDraft {
  name: string;
  notes: string | null;
  exercises: TemplateExerciseDraft[];
}

const DEFAULT_SETS = "3";
const DEFAULT_REPS = "8";
const DEFAULT_REST = "90";

/** A row while it is being edited: every cell stays a string so a half-typed
 *  "1" on the way to "12" is never rewritten under the user's cursor. */
interface EditorRow {
  id: string;
  name: string;
  sets: string;
  reps: string;
  rest: string;
  weight: string;
}

let rowCounter = 0;
const rowId = () => `row-${rowCounter++}`;

function numberOr(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : fallback;
}

function seedWeight(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function toRow(exercise: TemplateExerciseDraft): EditorRow {
  return {
    id: rowId(),
    name: exercise.name,
    sets: String(exercise.targetSets),
    reps: String(exercise.targetReps),
    rest: String(exercise.targetRestSeconds),
    weight: exercise.targetWeightKg === null ? "" : String(exercise.targetWeightKg),
  };
}

function blankRow(name: string): EditorRow {
  return { id: rowId(), name, sets: DEFAULT_SETS, reps: DEFAULT_REPS, rest: DEFAULT_REST, weight: "" };
}

/**
 * Create/edit sheet for a workout template.
 *
 * Purely controlled: it owns its draft, hands a plain object to onSubmit and
 * imports no server action. The caller decides whether that is a create or an
 * update, and re-validates everything server-side regardless.
 */
export function TemplateEditorDialog({
  open,
  onClose,
  onSubmit,
  pending,
  fieldErrors,
  initial,
  knownExercises,
  title,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (draft: TemplateDraft) => void;
  pending: boolean;
  fieldErrors?: FieldErrors;
  /** Null for a new template. Read once, when the sheet opens. */
  initial?: TemplateDraft | null;
  knownExercises: string[];
  title: string;
}) {
  const tw = useTranslations("workouts");

  const tc = useTranslations("common");
  const tpl = useTranslations("templates");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={tw("templateTargetsNote")}
      className="max-w-2xl"
    >
      {/* Modal only renders children while it is open, so the body mounts fresh
          on every open — its state seeds from `initial` in a lazy initialiser
          and needs no reset effect, which would otherwise re-fire and wipe the
          draft every time the parent re-rendered with a new `initial` object. */}
      <EditorBody
        key={initial?.name ?? "new"}
        initial={initial ?? null}
        knownExercises={knownExercises}
        pending={pending}
        fieldErrors={fieldErrors}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </Modal>
  );
}

function EditorBody({
  initial,
  knownExercises,
  pending,
  fieldErrors,
  onSubmit,
  onClose,
}: {
  initial: TemplateDraft | null;
  knownExercises: string[];
  pending: boolean;
  fieldErrors?: FieldErrors;
  onSubmit: (draft: TemplateDraft) => void;
  onClose: () => void;
}) {
  const tw = useTranslations("workouts");
  const tc = useTranslations("common");
  const tpl = useTranslations("templates");
  const datalistId = useId();
  const [name, setName] = useState(initial?.name ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [rows, setRows] = useState<EditorRow[]>(() => (initial?.exercises ?? []).map(toRow));
  const [query, setQuery] = useState("");

  const pool = useMemo(() => mergeExercisePool(knownExercises), [knownExercises]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const taken = new Set(rows.map((row) => row.name.trim().toLowerCase()));
    const available = pool.filter((exercise) => !taken.has(exercise.toLowerCase()));
    if (!q) return available.slice(0, 6);
    return available.filter((exercise) => exercise.toLowerCase().includes(q)).slice(0, 6);
  }, [pool, query, rows]);

  function addExercise(exerciseName: string) {
    const trimmed = exerciseName.trim();
    if (!trimmed) return;
    setRows((current) => [...current, blankRow(trimmed)]);
    setQuery("");
  }

  function patchRow(id: string, patch: Partial<EditorRow>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  /** No dnd library in this project — the GripVertical on the live screen is
   *  decorative — so reordering is two buttons. */
  function moveRow(index: number, delta: number) {
    setRows((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(index, 1);
      if (!moved) return current;
      next.splice(target, 0, moved);
      return next;
    });
  }

  function submit() {
    onSubmit({
      name,
      notes: notes.trim() || null,
      exercises: rows
        .filter((row) => row.name.trim())
        .map((row) => ({
          name: row.name.trim(),
          targetSets: numberOr(row.sets, Number(DEFAULT_SETS)),
          targetReps: numberOr(row.reps, Number(DEFAULT_REPS)),
          targetRestSeconds: numberOr(row.rest, Number(DEFAULT_REST)),
          targetWeightKg: seedWeight(row.weight),
        })),
    });
  }

  const totalSets = rows.reduce((sum, row) => sum + Math.max(0, numberOr(row.sets, 0)), 0);

  return (
    <div className="space-y-5">
      <Input
        label={tw("templateName")}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={tw("legDayPlaceholder")}
        error={fieldErrors?.name}
      />

      <datalist id={datalistId}>
        {pool.map((exercise) => (
          <option key={exercise} value={exercise} />
        ))}
      </datalist>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[13px] font-medium tracking-tight text-fg-muted">{tw("exercisesLabel")}</p>
          {rows.length > 0 && (
            <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
              {tw("exerciseCount", { count: rows.length })} · {tw("setCount", { count: totalSets })}
            </p>
          )}
        </div>

        {rows.map((row, index) => (
          <div key={row.id} className="rounded-xl border border-line bg-ink-850/60 p-3">
            <div className="flex items-center gap-1.5">
              <input
                value={row.name}
                onChange={(event) => patchRow(row.id, { name: event.target.value })}
                list={datalistId}
                placeholder={tw("exerciseNameAria")}
                aria-label={tw("exerciseNameNumbered", { n: index + 1 })}
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-3 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
              />
              <button
                type="button"
                onClick={() => moveRow(index, -1)}
                disabled={index === 0}
                aria-label={`Move ${row.name || `exercise ${index + 1}`} up`}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-ink-800 hover:text-fg disabled:pointer-events-none disabled:opacity-25"
              >
                <ArrowUp className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => moveRow(index, 1)}
                disabled={index === rows.length - 1}
                aria-label={`Move ${row.name || `exercise ${index + 1}`} down`}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-ink-800 hover:text-fg disabled:pointer-events-none disabled:opacity-25"
              >
                <ArrowDown className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => removeRow(row.id)}
                aria-label={tw("deleteTemplateAria", { name: row.name || tw("exerciseNumbered", { n: index + 1 }) })}
                className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2.5 grid grid-cols-4 gap-2">
              <NumericCell label={tw("setsLabel")}>
                <SetInput
                  value={row.sets}
                  onChange={(value) => patchRow(row.id, { sets: value })}
                  placeholder={DEFAULT_SETS}
                  label={tw("targetSetsAria", { name: row.name || tw("exerciseNumbered", { n: index + 1 }) })}
                />
              </NumericCell>
              <NumericCell label={tw("reps")}>
                <SetInput
                  value={row.reps}
                  onChange={(value) => patchRow(row.id, { reps: value })}
                  placeholder={DEFAULT_REPS}
                  label={`${row.name || `Exercise ${index + 1}`} target reps`}
                />
              </NumericCell>
              <NumericCell label={tw("restSeconds")}>
                <SetInput
                  value={row.rest}
                  onChange={(value) => patchRow(row.id, { rest: value })}
                  placeholder={DEFAULT_REST}
                  label={tw("restTargetSecondsAria", { name: row.name || tw("exerciseNumbered", { n: index + 1 }) })}
                  step="5"
                  muted
                />
              </NumericCell>
              <NumericCell label={tw("startKg")}>
                <SetInput
                  value={row.weight}
                  onChange={(value) => patchRow(row.id, { weight: value })}
                  placeholder="—"
                  label={tw("startWeightAria", { name: row.name || tw("exerciseNumbered", { n: index + 1 }) })}
                  step="0.5"
                  muted
                />
              </NumericCell>
            </div>
          </div>
        ))}

        {fieldErrors?.exercises && (
          <p className="text-[12.5px] text-critical" role="alert">
            {fieldErrors.exercises}
          </p>
        )}
      </div>

      {/* Add an exercise */}
      <div className="rounded-xl border border-line bg-ink-850/60 p-3.5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            addExercise(query);
          }}
          className="flex gap-2"
        >
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={tw("addExercisePlaceholder")}
            aria-label={tw("exerciseToAdd")}
            list={datalistId}
            className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-3 text-[14px] text-fg placeholder:text-fg-faint hover:border-line-strong focus:border-volt/60 focus:outline-none focus:ring-2 focus:ring-volt/20"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            className="h-10"
            disabled={!query.trim()}
            icon={<Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />}
          >
            Add
          </Button>
        </form>

        {suggestions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => addExercise(suggestion)}
                className="rounded-lg border border-line bg-ink-850 px-2.5 py-1.5 text-[12px] text-fg-muted transition-colors hover:border-volt/40 hover:bg-volt/[0.06] hover:text-fg"
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </div>

      <Textarea
        label={tw("templateNotes")}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        rows={2}
        placeholder={tw("templateNotesPlaceholder")}
        hint={tw("templateNotesHint")}
      />

      {/* Reproduces Modal's footer treatment. The buttons live inside the body
          because that is where the draft state lives. */}
      <div className="-mx-5 -mb-5 flex justify-end gap-2 border-t border-line px-5 py-4 sm:-mx-6 sm:-mb-6 sm:px-6">
        <Button variant="ghost" onClick={onClose} disabled={pending}>
          {tc("cancel")}
        </Button>
        <Button onClick={submit} loading={pending}>
          {tpl("saveTemplate")}
        </Button>
      </div>
    </div>
  );
}

function NumericCell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="sf-eyebrow mb-1.5">{label}</p>
      {children}
    </div>
  );
}
