import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ArrowUpRight, CircleCheck, CircleMinus, TriangleAlert } from "lucide-react";

import { goalMeta, type FitnessPlan } from "@/lib/fitness";
import { formatNumber, formatSigned } from "@/lib/format";
import { cn } from "@/lib/utils";

type Status = "empty" | "on-track" | "under" | "over";

/**
 * Reads today's intake against the plan and says one honest sentence about it.
 *
 * The status colour is backed by an icon and a sentence in every case, so
 * nothing here depends on hue alone.
 */
/** Which verdict today's intake earns, plus the numbers its copy interpolates. */
function assess(
  consumed: number,
  target: number,
): { status: Status; amount: number } {
  if (consumed <= 0) return { status: "empty", amount: target };

  const delta = consumed - target;
  const tolerance = Math.max(100, target * 0.05);

  if (Math.abs(delta) <= tolerance) {
    return { status: "on-track", amount: Math.round(tolerance) };
  }
  return delta < 0
    ? { status: "under", amount: Math.abs(delta) }
    : { status: "over", amount: delta };
}

const STATUS_META: Record<Status, { icon: typeof CircleCheck; className: string; ring: string }> = {
  "on-track": { icon: CircleCheck, className: "text-good", ring: "border-good/30 bg-good/10" },
  under: { icon: CircleMinus, className: "text-fg-muted", ring: "border-line-strong bg-ink-800" },
  over: { icon: TriangleAlert, className: "text-warn", ring: "border-warn/30 bg-warn/10" },
  empty: { icon: CircleMinus, className: "text-fg-faint", ring: "border-line-strong bg-ink-800" },
};

export async function GoalStatus({
  plan,
  consumedCalories,
}: {
  plan: FitnessPlan;
  consumedCalories: number;
}) {
  const [t, tg, locale] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("goals"),
    getLocale(),
  ]);

  const goal = goalMeta(plan.goal);
  const { status, amount } = assess(consumedCalories, plan.targetCalories);
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const amountText = formatNumber(amount, locale);

  return (
    <section className="sf-card flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">{t("goalStatus")}</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {tg(goal.value)}
            <span className="ms-2 text-[13px] font-normal text-fg-faint">
              {tg(`${goal.value}Tagline`)}
            </span>
          </h2>
        </div>
        <Link
          href="/goals"
          aria-label={t("goalStatus")}
          className="grid size-9 place-items-center rounded-lg border border-line bg-ink-850 text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
        >
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className={cn("mt-5 flex items-start gap-3 rounded-xl border p-4", meta.ring)}>
        <Icon className={cn("mt-0.5 size-4 shrink-0", meta.className)} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-snug text-fg">{t(`status.${status}.headline`, { amount: amountText })}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-fg-muted">{t(`status.${status}.detail`, { amount: amountText })}</p>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <Cell label={tg("bmr")} value={formatNumber(plan.bmr, locale)} />
        <Cell label={tg("tdee")} value={formatNumber(plan.tdee, locale)} />
        <Cell
          label={tg(plan.calorieDelta === 0 ? "atMaintenance" : plan.calorieDelta > 0 ? "surplus" : "deficit")}
          value={plan.calorieDelta === 0 ? "±0" : formatSigned(plan.calorieDelta)}
          accent
        />
      </dl>

      <p className="mt-4 text-[12px] leading-relaxed text-fg-faint">
        {tg("target")} {formatNumber(plan.targetCalories, locale)} kcal · {plan.proteinG}P /{" "}
        {plan.carbsG}C / {plan.fatsG}F
      </p>
    </section>
  );
}

function Cell({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="bg-ink-900 px-3 py-3.5">
      <dt className="sf-eyebrow">{label}</dt>
      <dd className={cn("sf-metric mt-1.5 text-[17px]", accent ? "text-volt" : "text-fg")}>
        {value}
      </dd>
    </div>
  );
}
