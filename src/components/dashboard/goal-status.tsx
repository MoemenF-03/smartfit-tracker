import Link from "next/link";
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
function assess(consumed: number, target: number): { status: Status; headline: string; detail: string } {
  if (consumed <= 0) {
    return {
      status: "empty",
      headline: "Nothing logged yet",
      detail: `Your budget for today is ${formatNumber(target)} kcal.`,
    };
  }

  const delta = consumed - target;
  const tolerance = Math.max(100, target * 0.05);

  if (Math.abs(delta) <= tolerance) {
    return {
      status: "on-track",
      headline: "On target",
      detail: `Within ${formatNumber(Math.round(tolerance))} kcal of plan. This is exactly where you want to be.`,
    };
  }

  if (delta < 0) {
    return {
      status: "under",
      headline: `${formatNumber(Math.abs(delta))} kcal under`,
      detail: "Still room in the budget — eat the rest of it before the day closes.",
    };
  }

  return {
    status: "over",
    headline: `${formatNumber(delta)} kcal over`,
    detail: "Above plan for today. One day doesn't undo a week, but note it.",
  };
}

const STATUS_META: Record<Status, { icon: typeof CircleCheck; className: string; ring: string }> = {
  "on-track": { icon: CircleCheck, className: "text-good", ring: "border-good/30 bg-good/10" },
  under: { icon: CircleMinus, className: "text-fg-muted", ring: "border-line-strong bg-ink-800" },
  over: { icon: TriangleAlert, className: "text-warn", ring: "border-warn/30 bg-warn/10" },
  empty: { icon: CircleMinus, className: "text-fg-faint", ring: "border-line-strong bg-ink-800" },
};

export function GoalStatus({
  plan,
  consumedCalories,
}: {
  plan: FitnessPlan;
  consumedCalories: number;
}) {
  const goal = goalMeta(plan.goal);
  const { status, headline, detail } = assess(consumedCalories, plan.targetCalories);
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <section className="sf-card flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sf-eyebrow">Goal status</p>
          <h2 className="mt-1.5 font-display text-[17px] font-semibold tracking-tight text-fg">
            {goal.label}
            <span className="ml-2 text-[13px] font-normal text-fg-faint">{goal.tagline}</span>
          </h2>
        </div>
        <Link
          href="/goals"
          aria-label="Open goals"
          className="grid size-9 place-items-center rounded-lg border border-line bg-ink-850 text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
        >
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <div className={cn("mt-5 flex items-start gap-3 rounded-xl border p-4", meta.ring)}>
        <Icon className={cn("mt-0.5 size-4 shrink-0", meta.className)} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-snug text-fg">{headline}</p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-fg-muted">{detail}</p>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line">
        <Cell label="BMR" value={formatNumber(plan.bmr)} />
        <Cell label="TDEE" value={formatNumber(plan.tdee)} />
        <Cell
          label={plan.calorieDelta === 0 ? "Maintenance" : plan.calorieDelta > 0 ? "Surplus" : "Deficit"}
          value={plan.calorieDelta === 0 ? "±0" : formatSigned(plan.calorieDelta)}
          accent
        />
      </dl>

      <p className="mt-4 text-[12px] leading-relaxed text-fg-faint">
        Target {formatNumber(plan.targetCalories)} kcal · {plan.proteinG}P / {plan.carbsG}C /{" "}
        {plan.fatsG}F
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
