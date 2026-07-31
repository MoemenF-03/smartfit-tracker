"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { updateProfile, type ProfileFormState } from "@/app/(app)/profile/actions";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import {
  ACTIVITY_LEVELS,
  buildPlan,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/fitness";
import { formatNumber } from "@/lib/format";
import type { CompleteProfile } from "@/lib/types";

const INITIAL: ProfileFormState = {};

/**
 * Physical stats.
 *
 * Every field here feeds BMR, so the panel previews the recalculated target
 * live as you type — you can see what a 2 kg change does before you commit it.
 */
export function ProfileForm({ profile }: { profile: CompleteProfile }) {
  const router = useRouter();
  const tt = useTranslations("toasts");
  const toast = useToast();
  const [state, formAction, pending] = useActionState(updateProfile, INITIAL);
  const lastNonce = useRef(0);
  const t = useTranslations("profile");
  const tg = useTranslations("goals");
  const ta = useTranslations("activity");
  const tOn = useTranslations("onboarding");
  const tAuth = useTranslations("auth");
  const tc = useTranslations("common");

  const [draft, setDraft] = useState({
    age: String(profile.age),
    gender: profile.gender as Gender,
    heightCm: String(profile.height_cm),
    weightKg: String(profile.weight_kg),
    activityLevel: profile.activity_level as ActivityLevel,
  });

  useEffect(() => {
    if (!state.nonce || state.nonce === lastNonce.current) return;
    lastNonce.current = state.nonce;

    if (state.ok) {
      toast.success(t("savedTitle"), t("savedBody"));
      router.refresh();
    } else if (state.error) {
      toast.error(tt("saveFailed"), state.error ? tt(state.error) : undefined);
    }
  }, [state, toast, router]);

  const preview = useMemo(() => {
    const age = Number(draft.age);
    const heightCm = Number(draft.heightCm);
    const weightKg = Number(draft.weightKg);
    if (![age, heightCm, weightKg].every(Number.isFinite)) return null;
    if (age <= 0 || heightCm <= 0 || weightKg <= 0) return null;
    return buildPlan(
      { age, gender: draft.gender, heightCm, weightKg, activityLevel: draft.activityLevel },
      profile.goal as Goal,
    );
  }, [draft, profile.goal]);

  const current = buildPlan(
    {
      age: profile.age,
      gender: profile.gender,
      heightCm: Number(profile.height_cm),
      weightKg: Number(profile.weight_kg),
      activityLevel: profile.activity_level,
    },
    profile.goal,
  );

  const changed = preview !== null && preview.targetCalories !== current.targetCalories;

  return (
    <form action={formAction} className="sf-card p-5 sm:p-6" noValidate>
      <p className="sf-eyebrow">{t("statsEyebrow")}</p>
      <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
        {t("statsTitle")}
      </h2>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">
        {t("statsSubtitle")}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Input
          label={tAuth("name")}
          name="full_name"
          defaultValue={profile.full_name ?? ""}
          error={state.fieldErrors?.full_name}
          containerClassName="sm:col-span-2"
        />

        <Input
          label={tOn("age")}
          name="age"
          type="number"
          inputMode="numeric"
          suffix={tc("units.years")}
          value={draft.age}
          onChange={(event) => setDraft((d) => ({ ...d, age: event.target.value }))}
          error={state.fieldErrors?.age}
        />

        <Select
          label={tOn("sex")}
          name="gender"
          value={draft.gender}
          onChange={(event) =>
            setDraft((d) => ({ ...d, gender: event.target.value as Gender }))
          }
          error={state.fieldErrors?.gender}
        >
          <option value="male">{tOn("male")}</option>
          <option value="female">{tOn("female")}</option>
        </Select>

        <Input
          label={tOn("height")}
          name="height_cm"
          type="number"
          inputMode="decimal"
          step="0.5"
          suffix={tc("units.cm")}
          value={draft.heightCm}
          onChange={(event) => setDraft((d) => ({ ...d, heightCm: event.target.value }))}
          error={state.fieldErrors?.height_cm}
        />

        <Input
          label={tOn("bodyWeight")}
          name="weight_kg"
          type="number"
          inputMode="decimal"
          step="0.1"
          suffix={tc("units.kg")}
          value={draft.weightKg}
          onChange={(event) => setDraft((d) => ({ ...d, weightKg: event.target.value }))}
          error={state.fieldErrors?.weight_kg}
          hint={state.fieldErrors?.weight_kg ? undefined : t("alsoLogs")}
        />

        <Select
          label={t("activity")}
          name="activity_level"
          value={draft.activityLevel}
          onChange={(event) =>
            setDraft((d) => ({ ...d, activityLevel: event.target.value as ActivityLevel }))
          }
          error={state.fieldErrors?.activity_level}
          containerClassName="sm:col-span-2"
        >
          {ACTIVITY_LEVELS.map((level) => (
            <option key={level.value} value={level.value}>
              {ta(level.value)} — {ta(`${level.value}Body`)} (×{level.multiplier})
            </option>
          ))}
        </Select>
      </div>

      {/* Live preview of what saving would do */}
      {preview && (
        <dl className="mt-6 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
          <PreviewCell label={tg("bmr")} value={formatNumber(preview.bmr)} />
          <PreviewCell label={tg("tdee")} value={formatNumber(preview.tdee)} />
          <PreviewCell
            label={tg("target")}
            value={formatNumber(preview.targetCalories)}
            accent={changed}
          />
        </dl>
      )}

      <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-[12.5px] leading-relaxed text-fg-faint">
          {changed
            ? t("willMove", {
                from: formatNumber(current.targetCalories),
                to: formatNumber(preview!.targetCalories),
              })
            : t("noChange")}
        </p>
        <Button type="submit" loading={pending} className="shrink-0">
          {t("saveChanges")}
        </Button>
      </div>
    </form>
  );
}

function PreviewCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="bg-ink-900 px-3 py-3.5">
      <dt className="sf-eyebrow">{label}</dt>
      <dd className={`sf-metric mt-1.5 text-[17px] ${accent ? "text-volt" : "text-fg"}`}>
        {value}
      </dd>
    </div>
  );
}
