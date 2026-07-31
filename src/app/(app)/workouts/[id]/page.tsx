import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Layers, Repeat, Weight } from "lucide-react";

import { DeleteSessionButton } from "@/components/workouts/delete-session-button";
import { SaveAsTemplateButton } from "@/components/workouts/save-as-template-button";
import { Stat } from "@/components/ui/stat";
import { requireOnboardedProfile } from "@/lib/auth";
import { estimateOneRepMax } from "@/lib/fitness";
import { formatDateLong, formatDuration, formatNumber } from "@/lib/format";
import { sessionSetCount, sessionVolume } from "@/lib/aggregate";
import { getSessionById } from "@/lib/queries";
import { sumBy } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("workouts");
  return { title: t("title") };
}

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireOnboardedProfile();
  const [t, locale] = await Promise.all([getTranslations("workouts"), getLocale()]);
  const { id } = await params;

  const session = await getSessionById(id);
  if (!session) notFound();

  const volume = sessionVolume(session);
  const sets = sessionSetCount(session);
  const reps = sumBy(session.workout_exercises ?? [], (exercise) =>
    sumBy(exercise.workout_sets ?? [], (set) => Number(set.reps)),
  );

  return (
    <div className="space-y-6">
      <Link
        href="/workouts"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-muted transition-colors hover:text-fg"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        {t("title")}
      </Link>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="sf-eyebrow">{formatDateLong(session.performed_on, locale)}</p>
          <h1 className="font-display text-[28px] font-semibold leading-none tracking-[-0.035em] text-fg sm:text-[34px]">
            <bdi>{session.name}</bdi>
          </h1>
        </div>
        <div className="flex shrink-0 gap-2">
          {/* Only the two scalars: the action re-reads the session server-side. */}
          <SaveAsTemplateButton sessionId={session.id} defaultName={session.name} />
          <DeleteSessionButton id={session.id} name={session.name} />
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("volume")} value={formatNumber(volume)} unit="kg" icon={Weight} />
        <Stat label={t("totalSets")} value={String(sets)} icon={Layers} />
        <Stat label={t("totalReps")} value={String(reps)} icon={Repeat} />
        <Stat
          label={t("duration")}
          value={session.duration_seconds > 0 ? formatDuration(session.duration_seconds) : "—"}
          icon={Clock}
        />
      </div>

      <div className="space-y-3">
        {session.workout_exercises.map((exercise) => {
          const exerciseVolume = sumBy(
            exercise.workout_sets,
            (set) => Number(set.reps) * Number(set.weight_kg),
          );
          const best = exercise.workout_sets.reduce(
            (top, set) => {
              const estimate = estimateOneRepMax(Number(set.reps), Number(set.weight_kg));
              return estimate > top.estimate ? { estimate, set } : top;
            },
            { estimate: 0, set: exercise.workout_sets[0] },
          );

          return (
            <section key={exercise.id} className="sf-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
                <h2 className="font-display text-[15px] font-semibold tracking-tight text-fg">
                  <bdi>{exercise.name}</bdi>
                </h2>
                <p className="sf-tabular font-mono text-[11.5px] text-fg-faint">
                  {formatNumber(exerciseVolume)} kg
                  {best.estimate > 0 && <> · e1RM {best.estimate} kg</>}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem]">
                  <thead>
                    <tr className="border-b border-line">
                      <th scope="col" className="sf-eyebrow px-4 py-2.5 text-left sm:px-5">
                        {t("set")}
                      </th>
                      <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right">
                        {t("weight")}
                      </th>
                      <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right">
                        {t("reps")}
                      </th>
                      <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right">
                        {t("volume")}
                      </th>
                      <th scope="col" className="sf-eyebrow px-4 py-2.5 text-right sm:px-5">
                        {t("rest")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {exercise.workout_sets.map((set) => (
                      <tr key={set.id}>
                        <td className="sf-tabular px-4 py-2.5 font-mono text-[12px] text-fg-faint sm:px-5">
                          {set.set_number}
                        </td>
                        <td className="sf-tabular px-4 py-2.5 text-right text-[13.5px] text-fg">
                          {Number(set.weight_kg)} kg
                        </td>
                        <td className="sf-tabular px-4 py-2.5 text-right text-[13.5px] text-fg">
                          {set.reps}
                        </td>
                        <td className="sf-tabular px-4 py-2.5 text-right text-[13.5px] text-fg-muted">
                          {formatNumber(Number(set.reps) * Number(set.weight_kg))} kg
                        </td>
                        <td className="sf-tabular px-4 py-2.5 text-right text-[13.5px] text-fg-muted sm:px-5">
                          {set.rest_seconds > 0 ? `${set.rest_seconds}s` : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          );
        })}
      </div>

      {session.notes && (
        <section className="sf-card p-5 sm:p-6">
          <p className="sf-eyebrow">{t("notes")}</p>
          <p className="mt-3 whitespace-pre-wrap text-[14px] leading-relaxed text-fg-muted">
            {session.notes}
          </p>
        </section>
      )}
    </div>
  );
}
