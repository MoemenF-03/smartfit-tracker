import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ArrowUpRight, Mail, ShieldCheck } from "lucide-react";

import { ProfileForm } from "@/components/profile/profile-form";
import { SignOutButton } from "@/components/profile/sign-out-button";
import { WeightPanel } from "@/components/profile/weight-panel";
import { PageHeader } from "@/components/ui/card";
import { requireOnboardedProfile } from "@/lib/auth";
import { getToday } from "@/lib/dates";
import { activityMeta, buildPlan, goalMeta } from "@/lib/fitness";
import { dateFnsLocaleFor, formatNumber, initials } from "@/lib/format";
import { getWeightLogs } from "@/lib/queries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profile");
  return { title: t("title") };
}

export default async function ProfilePage() {
  const { user, profile } = await requireOnboardedProfile();
  const [t, tg, tm, locale] = await Promise.all([
    getTranslations("profile"),
    getTranslations("goals"),
    getTranslations("macros"),
    getLocale(),
  ]);
  const [logs, today] = await Promise.all([getWeightLogs(365), getToday()]);

  const plan = buildPlan(
    {
      weightKg: Number(profile.weight_kg),
      heightCm: Number(profile.height_cm),
      age: profile.age,
      gender: profile.gender,
      activityLevel: profile.activity_level,
    },
    profile.goal,
  );

  const goal = goalMeta(profile.goal);
  const activity = activityMeta(profile.activity_level);
  const memberSince = format(parseISO(profile.created_at), "MMMM yyyy", {
    locale: dateFnsLocaleFor(locale),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        action={<SignOutButton />}
      />

      {/* Identity card */}
      <section className="sf-card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-volt/12 font-display text-[20px] font-semibold text-volt">
          {initials(profile.full_name, profile.email ?? user.email)}
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[20px] font-semibold tracking-tight text-fg">
            {profile.full_name ?? "Athlete"}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-fg-muted">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="size-3.5 text-fg-faint" aria-hidden="true" />
              {profile.email ?? user.email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-3.5 text-fg-faint" aria-hidden="true" />
              {t("memberSince", { date: memberSince })}
            </span>
          </p>
        </div>

        <Link
          href="/goals"
          className="flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-4 py-3 transition-colors hover:border-line-strong hover:bg-ink-800"
        >
          <div>
            <p className="sf-eyebrow">{t("currentGoal")}</p>
            <p className="mt-1 text-[13px] font-medium text-fg">
              {tg(goal.value)} · {formatNumber(plan.targetCalories, locale)} kcal
            </p>
          </div>
          <ArrowUpRight className="size-4 text-fg-faint" aria-hidden="true" />
        </Link>
      </section>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ProfileForm profile={profile} />
        </div>
        <div className="lg:col-span-5">
          <WeightPanel logs={logs} today={today} />
        </div>
      </div>

      {/* Current derived values, for reference */}
      <section className="sf-card p-5 sm:p-6">
        <p className="sf-eyebrow">{t("applied")}</p>
        <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
          {t("appliedTitle")}
        </h2>

        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
          <Cell label={tg("bmr")} value={`${formatNumber(plan.bmr)} kcal`} />
          <Cell label={tg("tdee")} value={`${formatNumber(plan.tdee)} kcal`} />
          <Cell label={tg("target")} value={`${formatNumber(plan.targetCalories)} kcal`} />
          <Cell label={t("activity")} value={`×${activity.multiplier}`} />
          <Cell label={tm("protein")} value={`${plan.proteinG} g`} />
          <Cell label={tm("carbs")} value={`${plan.carbsG} g`} />
          <Cell label={tm("fats")} value={`${plan.fatsG} g`} />
          <Cell label={t("weighIns")} value={String(logs.length)} />
        </dl>
      </section>
    </div>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-ink-900 px-4 py-3.5">
      <dt className="sf-eyebrow">{label}</dt>
      <dd className="sf-metric mt-1.5 text-[16px] text-fg">{value}</dd>
    </div>
  );
}
