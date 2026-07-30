"use client";

import { useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Mars,
  Ruler,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Venus,
  Weight,
} from "lucide-react";

import { completeOnboarding } from "@/app/onboarding/actions";
import { CHART_COLORS } from "@/components/charts/chart-core";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { OptionCard } from "@/components/ui/option-card";
import { useToast } from "@/components/ui/toast";
import {
  ACTIVITY_LEVELS,
  GOALS,
  buildPlan,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/fitness";
import { formatNumber, formatSigned } from "@/lib/format";
import { cn } from "@/lib/utils";

interface WizardState {
  fullName: string;
  age: string;
  gender: Gender | null;
  heightCm: string;
  weightKg: string;
  activityLevel: ActivityLevel | null;
  goal: Goal | null;
}

const STEPS = [
  { title: "Who's training?", caption: "The basics behind every calculation." },
  { title: "Your measurements", caption: "Height and weight drive your BMR." },
  { title: "How active are you?", caption: "Outside the gym counts too." },
  { title: "What are you chasing?", caption: "This sets your calorie target." },
  { title: "Your plan", caption: "Calculated from your numbers, not averages." },
];

const GOAL_ICONS = {
  bulking: TrendingUp,
  shredding: TrendingDown,
  maintenance: Sparkles,
} as const;

export function OnboardingWizard({ initialName }: { initialName: string }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [touched, setTouched] = useState(false);

  const [state, setState] = useState<WizardState>({
    fullName: initialName,
    age: "",
    gender: null,
    heightCm: "",
    weightKg: "",
    activityLevel: null,
    goal: null,
  });

  const set = <K extends keyof WizardState>(key: K, value: WizardState[K]) =>
    setState((current) => ({ ...current, [key]: value }));

  const age = Number(state.age);
  const heightCm = Number(state.heightCm);
  const weightKg = Number(state.weightKg);

  // Field-level messages, shown only once the user has tried to advance.
  const errors = useMemo(() => {
    const out: Record<string, string> = {};
    if (step === 0) {
      if (!state.fullName.trim()) out.fullName = "We need something to call you.";
      if (!state.age) out.age = "Age is required.";
      else if (!Number.isFinite(age) || age < 13 || age > 100)
        out.age = "Age looks off — enter 13–100.";
      if (!state.gender) out.gender = "Pick the formula variant that applies to you.";
    }
    if (step === 1) {
      if (!state.heightCm) out.heightCm = "Height is required.";
      else if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250)
        out.heightCm = "Height looks off — enter 100–250 cm.";
      if (!state.weightKg) out.weightKg = "Weight is required.";
      else if (!Number.isFinite(weightKg) || weightKg < 30 || weightKg > 300)
        out.weightKg = "Weight looks off — enter 30–300 kg.";
    }
    if (step === 2 && !state.activityLevel) out.activityLevel = "Pick your activity level.";
    if (step === 3 && !state.goal) out.goal = "Pick a goal.";
    return out;
  }, [step, state, age, heightCm, weightKg]);

  const stepValid = Object.keys(errors).length === 0;

  // Available from step 2 onward — the preview strip needs it before the review.
  const plan = useMemo(() => {
    if (!state.gender || !state.activityLevel) return null;
    if (!Number.isFinite(age) || !Number.isFinite(heightCm) || !Number.isFinite(weightKg))
      return null;
    return buildPlan(
      { age, gender: state.gender, heightCm, weightKg, activityLevel: state.activityLevel },
      state.goal ?? "maintenance",
    );
  }, [state.gender, state.activityLevel, state.goal, age, heightCm, weightKg]);

  function go(next: number) {
    if (next > step && !stepValid) {
      setTouched(true);
      return;
    }
    setTouched(false);
    setDirection(next > step ? 1 : -1);
    setStep(next);
  }

  function submit() {
    if (!state.gender || !state.activityLevel || !state.goal) return;
    startTransition(async () => {
      const result = await completeOnboarding({
        fullName: state.fullName.trim(),
        age,
        gender: state.gender as Gender,
        heightCm,
        weightKg,
        activityLevel: state.activityLevel as ActivityLevel,
        goal: state.goal as Goal,
      });
      // Success redirects server-side; only failures come back.
      if (result && !result.ok) toast.error("Setup failed", result.error);
    });
  }

  const showError = (key: string) => (touched ? errors[key] : undefined);
  const current = STEPS[step]!;

  return (
    <div className="w-full max-w-xl">
      {/* Progress — five segments, filled left to right. */}
      <div className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <p className="sf-eyebrow">
            Step {String(step + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
          </p>
          {plan && step < 4 && (
            <p className="sf-tabular font-mono text-[11px] text-fg-faint">
              TDEE ≈ {formatNumber(plan.tdee)} kcal
            </p>
          )}
        </div>
        <div className="flex gap-1.5">
          {STEPS.map((_, index) => (
            <div key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-ink-800">
              <motion.div
                className="h-full rounded-full bg-volt"
                initial={false}
                animate={{ width: index <= step ? "100%" : "0%" }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mb-7">
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.035em] text-fg sm:text-[34px]">
          {current.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">{current.caption}</p>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: direction * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: direction * -24 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          {step === 0 && (
            <div className="space-y-5">
              <Input
                label="Name"
                value={state.fullName}
                onChange={(e) => set("fullName", e.target.value)}
                placeholder="Alex Rivera"
                autoFocus
                error={showError("fullName")}
              />
              <Input
                label="Age"
                type="number"
                inputMode="numeric"
                value={state.age}
                onChange={(e) => set("age", e.target.value)}
                placeholder="27"
                suffix="yrs"
                error={showError("age")}
              />
              <fieldset>
                <legend className="mb-2 block text-[13px] font-medium tracking-tight text-fg-muted">
                  Biological sex
                </legend>
                <div className="grid grid-cols-2 gap-2" role="radiogroup">
                  <OptionCard
                    selected={state.gender === "male"}
                    onSelect={() => set("gender", "male")}
                    title="Male"
                    icon={<Mars className="size-4" aria-hidden="true" />}
                  />
                  <OptionCard
                    selected={state.gender === "female"}
                    onSelect={() => set("gender", "female")}
                    title="Female"
                    icon={<Venus className="size-4" aria-hidden="true" />}
                  />
                </div>
                <p className="mt-2 text-[12.5px] text-fg-faint">
                  Mifflin-St Jeor uses a different constant for each — it changes your BMR by 166
                  kcal.
                </p>
                {showError("gender") && (
                  <p className="mt-2 text-[12.5px] text-critical">{errors.gender}</p>
                )}
              </fieldset>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <Input
                label="Height"
                type="number"
                inputMode="decimal"
                step="0.5"
                value={state.heightCm}
                onChange={(e) => set("heightCm", e.target.value)}
                placeholder="180"
                suffix="cm"
                autoFocus
                error={showError("heightCm")}
              />
              <Input
                label="Body weight"
                type="number"
                inputMode="decimal"
                step="0.1"
                value={state.weightKg}
                onChange={(e) => set("weightKg", e.target.value)}
                placeholder="78.5"
                suffix="kg"
                error={showError("weightKg")}
                hint={
                  showError("weightKg")
                    ? undefined
                    : "Today's weight becomes the first point on your trend chart."
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <StatChip icon={Ruler} label="Height" value={state.heightCm ? `${state.heightCm} cm` : "—"} />
                <StatChip icon={Weight} label="Weight" value={state.weightKg ? `${state.weightKg} kg` : "—"} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2" role="radiogroup" aria-label="Activity level">
              {ACTIVITY_LEVELS.map((level) => (
                <OptionCard
                  key={level.value}
                  selected={state.activityLevel === level.value}
                  onSelect={() => set("activityLevel", level.value)}
                  title={level.label}
                  description={level.description}
                  meta={`×${level.multiplier}`}
                />
              ))}
              {showError("activityLevel") && (
                <p className="pt-1 text-[12.5px] text-critical">{errors.activityLevel}</p>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-2" role="radiogroup" aria-label="Goal">
              {GOALS.map((goal) => {
                const Icon = GOAL_ICONS[goal.value];
                return (
                  <OptionCard
                    key={goal.value}
                    selected={state.goal === goal.value}
                    onSelect={() => set("goal", goal.value)}
                    title={`${goal.label} — ${goal.tagline}`}
                    description={goal.description}
                    meta={goal.delta === 0 ? "TDEE" : formatSigned(goal.delta, " kcal")}
                    icon={<Icon className="size-4" aria-hidden="true" />}
                  />
                );
              })}
              {showError("goal") && <p className="pt-1 text-[12.5px] text-critical">{errors.goal}</p>}
            </div>
          )}

          {step === 4 && plan && (
            <div className="space-y-4">
              <div className="sf-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-4">
                  <div>
                    <p className="sf-eyebrow">Daily target</p>
                    <p className="sf-metric mt-1.5 text-[38px] leading-none text-fg">
                      {formatNumber(plan.targetCalories)}
                      <span className="ml-1.5 font-sans text-sm font-medium text-fg-faint">
                        kcal
                      </span>
                    </p>
                  </div>
                  <div className="grid size-11 place-items-center rounded-xl border border-volt/30 bg-volt/10">
                    <Flame className="size-5 text-volt" aria-hidden="true" strokeWidth={1.75} />
                  </div>
                </div>

                <dl className="grid grid-cols-3 divide-x divide-line">
                  <PlanCell label="BMR" value={formatNumber(plan.bmr)} unit="kcal" />
                  <PlanCell label="TDEE" value={formatNumber(plan.tdee)} unit="kcal" />
                  <PlanCell
                    label={plan.calorieDelta === 0 ? "At maintenance" : plan.calorieDelta > 0 ? "Surplus" : "Deficit"}
                    value={plan.calorieDelta === 0 ? "0" : formatSigned(plan.calorieDelta)}
                    unit="kcal"
                    accent
                  />
                </dl>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <MacroCell label="Protein" grams={plan.proteinG} color={CHART_COLORS.protein} />
                <MacroCell label="Carbs" grams={plan.carbsG} color={CHART_COLORS.carbs} />
                <MacroCell label="Fats" grams={plan.fatsG} color={CHART_COLORS.fats} />
              </div>

              <p className="text-[12.5px] leading-relaxed text-fg-faint">
                Protein is set at 2 g per kg of bodyweight, fats at 25% of your target calories,
                and carbohydrate fills the remainder. Everything recalculates when you log a new
                body weight or change your goal.
              </p>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-9 flex items-center gap-3">
        {step > 0 && (
          <Button
            variant="ghost"
            onClick={() => go(step - 1)}
            disabled={pending}
            icon={<ArrowLeft className="size-4" aria-hidden="true" />}
          >
            Back
          </Button>
        )}
        <div className="flex-1" />
        {step < STEPS.length - 1 ? (
          <Button onClick={() => go(step + 1)} size="lg" className="min-w-36">
            Continue
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button onClick={submit} size="lg" loading={pending} className="min-w-44">
            Start tracking
            <Check className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

function StatChip({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Ruler;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-ink-900 px-3.5 py-3">
      <Icon className="size-4 text-fg-faint" aria-hidden="true" strokeWidth={1.75} />
      <div>
        <p className="sf-eyebrow">{label}</p>
        <p className="sf-tabular mt-1 text-[13px] font-medium text-fg">{value}</p>
      </div>
    </div>
  );
}

function PlanCell({
  label,
  value,
  unit,
  accent,
}: {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}) {
  return (
    <div className="px-5 py-4">
      <dt className="sf-eyebrow">{label}</dt>
      <dd className={cn("sf-metric mt-1.5 text-[19px]", accent ? "text-volt" : "text-fg")}>
        {value}
        <span className="ml-1 font-sans text-[11px] font-medium text-fg-faint">{unit}</span>
      </dd>
    </div>
  );
}

function MacroCell({ label, grams, color }: { label: string; grams: number; color: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-900 p-4">
      <div className="flex items-center gap-2">
        <span
          className="size-2 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <p className="text-[12px] font-medium text-fg-muted">{label}</p>
      </div>
      <p className="sf-metric mt-2 text-[22px] text-fg">
        {grams}
        <span className="ml-0.5 font-sans text-[12px] font-medium text-fg-faint">g</span>
      </p>
    </div>
  );
}
