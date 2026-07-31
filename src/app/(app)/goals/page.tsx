import type { Metadata } from "next";
import { ArrowRight, Flame } from "lucide-react";

import { CHART_COLORS } from "@/components/charts/chart-core";
import { GoalSelector } from "@/components/goals/goal-selector";
import { PageHeader } from "@/components/ui/card";
import { requireOnboardedProfile } from "@/lib/auth";
import {
  activityMeta,
  buildPlan,
  FAT_CALORIE_SHARE,
  goalMeta,
  KCAL_PER_G,
  PROTEIN_G_PER_KG,
} from "@/lib/fitness";
import { formatDateShort, formatNumber, formatSigned } from "@/lib/format";
import { getLocale, getTranslations } from "next-intl/server";

import { getGoalHistory } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("goalsPage");
  return { title: t("title") };
}

export default async function GoalsPage() {
  const { profile } = await requireOnboardedProfile();
  const [t, tg, tm, ta, locale] = await Promise.all([
    getTranslations("goalsPage"),
    getTranslations("goals"),
    getTranslations("macros"),
    getTranslations("activity"),
    getLocale(),
  ]);

  const stats = {
    weightKg: Number(profile.weight_kg),
    heightCm: Number(profile.height_cm),
    age: profile.age,
    gender: profile.gender,
    activityLevel: profile.activity_level,
  };

  const plan = buildPlan(stats, profile.goal);
  const goal = goalMeta(profile.goal);
  const activity = activityMeta(profile.activity_level);
  const history = await getGoalHistory(20);

  const proteinKcal = plan.proteinG * KCAL_PER_G.protein;
  const fatKcal = plan.fatsG * KCAL_PER_G.fats;
  const carbKcal = plan.carbsG * KCAL_PER_G.carbs;

  // The literal Mifflin-St Jeor expression with this athlete's numbers in it.
  const bmrFormula =
    profile.gender === "male"
      ? `(10 × ${stats.weightKg}) + (6.25 × ${stats.heightCm}) − (5 × ${stats.age}) + 5`
      : `(10 × ${stats.weightKg}) + (6.25 × ${stats.heightCm}) − (5 × ${stats.age}) − 161`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
      />

      {/* Hero target */}
      <section className="sf-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-5 p-5 sm:p-6">
          <div>
            <p className="sf-eyebrow">{t("dailyTarget", { goal: tg(goal.value) })}</p>
            <p className="sf-metric mt-2 text-[46px] leading-none text-fg sm:text-[54px]">
              {formatNumber(plan.targetCalories)}
              <span className="ml-2 font-sans text-base font-medium text-fg-faint">kcal</span>
            </p>
            <p className="mt-2.5 text-[13px] text-fg-muted">
              {plan.calorieDelta === 0
                ? t("atExpenditure")
                : t("againstTdee", {
                    delta: formatSigned(plan.calorieDelta),
                    tdee: formatNumber(plan.tdee, locale),
                  })}
            </p>
          </div>
          <div className="grid size-14 place-items-center rounded-2xl border border-volt/30 bg-volt/10">
            <Flame className="size-6 text-volt" aria-hidden="true" strokeWidth={1.75} />
          </div>
        </div>

        {/* The calculation chain */}
        <ol className="divide-y divide-line border-t border-line">
          <Step
            index="01"
            title={t("step1")}
            formula={bmrFormula}
            note={t("step1Note", { variant: t(profile.gender === "male" ? "male" : "female") })}
            result={`${formatNumber(plan.bmr)} kcal`}
          />
          <Step
            index="02"
            title={t("step2")}
            formula={`${formatNumber(plan.bmr)} × ${activity.multiplier}`}
            note={t("step2Note", {
              level: ta(profile.activity_level),
              description: ta(`${profile.activity_level}Body`),
            })}
            result={`${formatNumber(plan.tdee)} kcal`}
          />
          <Step
            index="03"
            title={t("step3", { goal: tg(goal.value) })}
            formula={`${formatNumber(plan.tdee)} ${plan.calorieDelta >= 0 ? "+" : "−"} ${Math.abs(plan.calorieDelta)}`}
            note={tg(`${goal.value}Body`)}
            result={`${formatNumber(plan.targetCalories)} kcal`}
            accent
          />
        </ol>
      </section>

      {/* Macro split */}
      <section className="sf-card p-5 sm:p-6">
        <p className="sf-eyebrow">{t("macroStep")}</p>
        <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
          {t("macroTitle")}
        </h2>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <MacroBreakdown
            label={tm("protein")}
            color={CHART_COLORS.protein}
            grams={plan.proteinG}
            kcal={proteinKcal}
            total={plan.targetCalories}
            rule={t("proteinRule", { perKg: PROTEIN_G_PER_KG, weight: stats.weightKg })}
          />
          <MacroBreakdown
            label={tm("fats")}
            color={CHART_COLORS.fats}
            grams={plan.fatsG}
            kcal={fatKcal}
            total={plan.targetCalories}
            rule={t("fatRule", {
              percent: Math.round(FAT_CALORIE_SHARE * 100),
              target: formatNumber(plan.targetCalories, locale),
            })}
          />
          <MacroBreakdown
            label={tm("carbs")}
            color={CHART_COLORS.carbs}
            grams={plan.carbsG}
            kcal={carbKcal}
            total={plan.targetCalories}
            rule={t("carbRule")}
          />
        </div>

        {/* One stacked bar showing the split, with a 2px surface gap between segments */}
        <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
          {[
            { value: proteinKcal, color: CHART_COLORS.protein },
            { value: fatKcal, color: CHART_COLORS.fats },
            { value: carbKcal, color: CHART_COLORS.carbs },
          ].map((segment, index) => (
            <div
              key={index}
              style={{
                backgroundColor: segment.color,
                width: `${(segment.value / Math.max(plan.targetCalories, 1)) * 100}%`,
              }}
              aria-hidden="true"
            />
          ))}
        </div>
        <p className="mt-3 text-[12px] text-fg-faint">
          {formatNumber(proteinKcal)} + {formatNumber(fatKcal)} + {formatNumber(carbKcal)} ={" "}
          {formatNumber(proteinKcal + fatKcal + carbKcal)} kcal
        </p>
      </section>

      <GoalSelector current={profile.goal} stats={stats} />

      {/* History */}
      <section className="sf-card overflow-hidden">
        <div className="px-5 py-4 sm:px-6">
          <p className="sf-eyebrow">{t("history")}</p>
          <h2 className="mt-1 font-display text-[17px] font-semibold tracking-tight text-fg">
            {t("historyTitle")}
          </h2>
        </div>

        {history.length === 0 ? (
          <p className="border-t border-line px-5 py-10 text-center text-[13px] text-fg-muted sm:px-6">
            {t("historyEmpty")}
          </p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6"
              >
                <div>
                  <p className="text-[13.5px] font-medium text-fg">
                    {tg(entry.goal)}
                    <span className="ml-2 font-mono text-[11px] uppercase tracking-wider text-fg-faint">
                      {formatDateShort(entry.created_at.slice(0, 10), locale)}
                    </span>
                  </p>
                  <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-faint">
                    {Number(entry.weight_kg)} kg · BMR {formatNumber(Number(entry.bmr))} · TDEE{" "}
                    {formatNumber(Number(entry.tdee))}
                  </p>
                </div>
                <p className="sf-tabular text-[14px] font-medium text-fg">
                  {formatNumber(Number(entry.target_calories))}
                  <span className="ml-1 font-mono text-[10.5px] text-fg-faint">kcal</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Step({
  index,
  title,
  formula,
  note,
  result,
  accent,
}: {
  index: string;
  title: string;
  formula: string;
  note: string;
  result: string;
  accent?: boolean;
}) {
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
      <span className="font-mono text-[11px] tracking-[0.14em] text-fg-faint">{index}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium text-fg">{title}</p>
        <p className="sf-tabular mt-1 font-mono text-[11.5px] text-fg-muted">{formula}</p>
        <p className="mt-1 text-[12px] leading-relaxed text-fg-faint">{note}</p>
      </div>
      <div className="flex items-center gap-2">
        <ArrowRight className="size-3.5 text-fg-faint" aria-hidden="true" />
        <span
          className={`sf-metric text-[18px] ${accent ? "text-volt" : "text-fg"}`}
        >
          {result}
        </span>
      </div>
    </li>
  );
}

function MacroBreakdown({
  label,
  color,
  grams,
  kcal,
  total,
  rule,
}: {
  label: string;
  color: string;
  grams: number;
  kcal: number;
  total: number;
  rule: string;
}) {
  const share = total > 0 ? Math.round((kcal / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-line bg-ink-850 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          <p className="text-[13px] font-medium text-fg">{label}</p>
        </div>
        <p className="sf-tabular font-mono text-[11px] text-fg-faint">{share}%</p>
      </div>

      <p className="sf-metric mt-2.5 text-[26px] text-fg">
        {grams}
        <span className="ml-0.5 font-sans text-[12px] font-medium text-fg-faint">g</span>
      </p>
      <p className="sf-tabular mt-1 font-mono text-[11px] text-fg-muted">
        {formatNumber(kcal)} kcal
      </p>
      <p className="mt-2.5 border-t border-line pt-2.5 text-[11.5px] leading-relaxed text-fg-faint">
        {rule}
      </p>
    </div>
  );
}
