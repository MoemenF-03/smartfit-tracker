"use client";

import { useOptimistic, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Scale, Trash2 } from "lucide-react";

import { addWeightLog, deleteWeightLog } from "@/app/(app)/profile/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { formatDateRelative, formatWeight } from "@/lib/format";
import type { WeightLog } from "@/lib/types";
import type { FieldErrors } from "@/lib/validation";

/**
 * Body weight log.
 *
 * One entry per day — logging the same date twice replaces it rather than
 * stacking duplicates, which is what people actually mean when they re-weigh.
 */
export function WeightPanel({ logs, today }: { logs: WeightLog[]; today: string }) {
  const router = useRouter();
  const tt = useTranslations("toasts");
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const t = useTranslations("profile");
  const tw = useTranslations("workouts");
  const tc = useTranslations("common");
  const locale = useLocale();

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>();
  const [confirmTarget, setConfirmTarget] = useState<WeightLog | null>(null);

  // Newest first for the list.
  const ordered = [...logs].sort((a, b) => b.logged_on.localeCompare(a.logged_on));
  const [optimisticLogs, removeOptimistic] = useOptimistic(
    ordered,
    (state: WeightLog[], id: string) => state.filter((log) => log.id !== id),
  );

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await addWeightLog(formData);
      if (!result.ok) {
        setFieldErrors(result.fieldErrors);
        toast.error(tt("logFailed"), tt(result.error));
        return;
      }
      setFieldErrors(undefined);
      formRef.current?.reset();
      toast.success(t("weightLogged"), t("weightLoggedBody"));
      router.refresh();
    });
  }

  function handleDelete(log: WeightLog) {
    setConfirmTarget(null);
    startTransition(async () => {
      removeOptimistic(log.id);
      const result = await deleteWeightLog(log.id);
      if (!result.ok) toast.error(tt("deleteFailed"), tt(result.error));
      else
        toast.success(
          t("entryRemoved"),
          formatDateRelative(log.logged_on, locale, {
            today: tc("today"),
            yesterday: tc("yesterday"),
          }),
        );
      router.refresh();
    });
  }

  return (
    <>
      <section className="sf-card overflow-hidden">
        <div className="p-5 sm:p-6">
          <p className="sf-eyebrow">{t("weightEyebrow")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("weightTitle")}
          </h2>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
            {t("weightSubtitle")}
          </p>

          <form ref={formRef} action={handleSubmit} className="mt-5 space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label={tw("weight")}
                name="weight_kg"
                type="number"
                inputMode="decimal"
                step="0.1"
                suffix={tc("units.kg")}
                placeholder="78.4"
                required
                error={fieldErrors?.weight_kg}
              />
              <Input
                label={t("date")}
                name="logged_on"
                type="date"
                defaultValue={today}
                max={today}
                required
                error={fieldErrors?.logged_on}
              />
            </div>

            <Input
              label={t("note")}
              name="note"
              placeholder={t("notePlaceholder")}
              error={fieldErrors?.note}
            />

            <Button type="submit" loading={pending} fullWidth>
              {t("logWeight")}
            </Button>
          </form>
        </div>

        {optimisticLogs.length === 0 ? (
          <div className="border-t border-line px-5 py-10 text-center sm:px-6">
            <Scale className="mx-auto size-5 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
            <p className="mt-3 text-[13.5px] font-medium text-fg">{t("noWeighIns")}</p>
            <p className="mx-auto mt-1 max-w-xs text-[12.5px] leading-relaxed text-fg-muted">
              {t("noWeighInsBody")}
            </p>
          </div>
        ) : (
          <div className="max-h-96 overflow-y-auto border-t border-line">
            <ul className="divide-y divide-line">
              <AnimatePresence initial={false}>
                {optimisticLogs.map((log, index) => {
                  const previous = optimisticLogs[index + 1];
                  const delta = previous
                    ? Number(log.weight_kg) - Number(previous.weight_kg)
                    : null;

                  return (
                    <motion.li
                      key={log.id}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex items-center gap-3 px-5 py-3 sm:px-6"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="sf-tabular text-[14px] font-medium text-fg">
                          {formatWeight(Number(log.weight_kg))}
                          {delta !== null && Math.abs(delta) >= 0.05 && (
                            <span className="ml-2 font-mono text-[11px] text-fg-faint">
                              {delta > 0 ? "+" : ""}
                              {delta.toFixed(1)}
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-fg-faint">
                          {formatDateRelative(log.logged_on, locale, { today: tc("today"), yesterday: tc("yesterday") })}
                          {log.note && ` · ${log.note}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setConfirmTarget(log)}
                        aria-label={t("deleteWeighInAria", {
                          date: formatDateRelative(log.logged_on, locale, {
                            today: tc("today"),
                            yesterday: tc("yesterday"),
                          }),
                        })}
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-faint transition-colors hover:bg-critical/10 hover:text-critical"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => confirmTarget && handleDelete(confirmTarget)}
        title={t("deleteWeighIn")}
        description={t("deleteWeighInBody", {
          date: confirmTarget
            ? formatDateRelative(confirmTarget.logged_on, locale, {
                today: tc("today"),
                yesterday: tc("yesterday"),
              })
            : "",
        })}
      />
    </>
  );
}
