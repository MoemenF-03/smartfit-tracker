import "server-only";
import { getTranslations } from "next-intl/server";

import { generateJson, type ResponseSchema } from "@/lib/ai/gemini";
import type { Goal } from "@/lib/fitness";

/**
 * Coaching suggestions.
 *
 * PRIVACY CONTRACT: the prompts built here carry derived numbers only —
 * remaining macros, a goal word, exercise names and recent loads. Never a name,
 * email, user id, date of birth or anything that identifies a person. The free
 * Gemini tier may use submitted content to improve Google's models, so the
 * defence is not to send anything worth protecting in the first place.
 */

export interface MealSuggestion {
  name: string;
  description: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatsG: number;
}

export interface ExerciseSuggestion {
  name: string;
  sets: number;
  reps: string;
  note: string;
}

export interface TrainingSuggestion {
  focus: string;
  rationale: string;
  exercises: ExerciseSuggestion[];
}

export type CoachResult<T> = { ok: true; data: T } | { ok: false; error: string };

const GOAL_FRAMING: Record<Goal, string> = {
  bulking: "in a lean bulk (calorie surplus, building muscle)",
  shredding: "cutting (calorie deficit, preserving muscle)",
  maintenance: "eating at maintenance",
};

// --- Meals -----------------------------------------------------------------

const MEAL_SCHEMA: ResponseSchema = {
  type: "OBJECT",
  properties: {
    suggestions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING", description: "Short dish name." },
          description: {
            type: "STRING",
            description: "One sentence: what's in it and rough quantities.",
          },
          calories: { type: "NUMBER" },
          protein_g: { type: "NUMBER" },
          carbs_g: { type: "NUMBER" },
          fats_g: { type: "NUMBER" },
        },
        required: ["name", "description", "calories", "protein_g", "carbs_g", "fats_g"],
      },
    },
  },
  required: ["suggestions"],
};

const MEAL_SYSTEM = `You suggest realistic meals that fit a remaining macronutrient budget.

Rules:
- Return exactly 3 suggestions of varying size and effort (one quick/no-cook option, one full meal, one lighter option).
- Each suggestion's macros must fit within the remaining budget given. Prioritise hitting the remaining protein.
- Use everyday ingredients and state rough quantities in the description ("150 g chicken, 200 g rice, salad").
- calories should be consistent with protein*4 + carbs*4 + fats*9.
- Be concrete. No preamble, no disclaimers, no commentary about the person.`;

export async function suggestMeals(input: {
  remainingCalories: number;
  remainingProteinG: number;
  remainingCarbsG: number;
  remainingFatsG: number;
  goal: Goal;
  mealType: string;
}): Promise<CoachResult<MealSuggestion[]>> {
  const tAi = await getTranslations("ai");
  // A budget that's already blown has no meal that fits it.
  if (input.remainingCalories < 50) {
    return {
      ok: false,
      error: tAi("targetHit"),
    };
  }

  const prompt = [
    `Someone ${GOAL_FRAMING[input.goal]} has this left for the rest of today:`,
    `- ${Math.round(input.remainingCalories)} kcal`,
    `- ${Math.round(input.remainingProteinG)} g protein`,
    `- ${Math.round(input.remainingCarbsG)} g carbohydrate`,
    `- ${Math.round(input.remainingFatsG)} g fat`,
    ``,
    `Suggest 3 options for ${input.mealType}.`,
  ].join("\n");

  const result = await generateJson<{
    suggestions: {
      name: string;
      description: string;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fats_g: number;
    }[];
  }>({
    system: MEAL_SYSTEM,
    prompt,
    schema: MEAL_SCHEMA,
    temperature: 0.7,
    maxOutputTokens: 4000,
  });

  if (!result.ok) return { ok: false, error: result.error };

  const suggestions = (result.data.suggestions ?? [])
    .slice(0, 3)
    .map((s) => ({
      name: String(s.name).slice(0, 60),
      description: String(s.description).slice(0, 200),
      calories: Math.max(0, Math.round(s.calories)),
      proteinG: Math.max(0, Math.round(s.protein_g)),
      carbsG: Math.max(0, Math.round(s.carbs_g)),
      fatsG: Math.max(0, Math.round(s.fats_g)),
    }))
    .filter((s) => s.calories > 0);

  if (suggestions.length === 0) {
    return { ok: false, error: tAi("noSuggestions") };
  }

  return { ok: true, data: suggestions };
}

// --- Training --------------------------------------------------------------

const TRAINING_SCHEMA: ResponseSchema = {
  type: "OBJECT",
  properties: {
    focus: { type: "STRING", description: "Short session name, e.g. 'Push Day'." },
    rationale: {
      type: "STRING",
      description: "One sentence explaining why this session, given recent training.",
    },
    exercises: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          sets: { type: "NUMBER" },
          reps: { type: "STRING", description: "Rep target, e.g. '6-8'." },
          note: { type: "STRING", description: "Brief loading or execution cue." },
        },
        required: ["name", "sets", "reps", "note"],
      },
    },
  },
  required: ["focus", "rationale", "exercises"],
};

const TRAINING_SYSTEM = `You are a strength coach planning the next training session.

Rules:
- Return 4 to 6 exercises, compound movements first.
- Look at what was trained recently and pick muscle groups that have had the most recovery. Do not repeat yesterday's focus.
- If a lift's recent top weight is given, suggest a sensible progression in the note (e.g. "try 85 kg").
- Keep notes to a short cue. No warm-up advice, no disclaimers, no commentary about the person.
- Use standard gym exercise names.`;

export async function suggestTraining(input: {
  goal: Goal;
  /** Most recent sessions, newest first. Names and dates only. */
  recentSessions: { name: string; daysAgo: number; exercises: string[] }[];
  /** Best recent working weight per exercise, for progression hints. */
  topLifts: { name: string; weightKg: number; reps: number }[];
}): Promise<CoachResult<TrainingSuggestion>> {
  const tAi = await getTranslations("ai");
  const history =
    input.recentSessions.length > 0
      ? input.recentSessions
          .slice(0, 6)
          .map(
            (s) =>
              `- ${s.daysAgo === 0 ? "today" : `${s.daysAgo}d ago`}: ${s.name} (${
                s.exercises.slice(0, 6).join(", ") || "no exercises recorded"
              })`,
          )
          .join("\n")
      : "- no sessions logged yet";

  const lifts =
    input.topLifts.length > 0
      ? input.topLifts
          .slice(0, 8)
          .map((l) => `- ${l.name}: ${l.weightKg} kg × ${l.reps}`)
          .join("\n")
      : "- no logged lifts yet";

  const prompt = [
    `Goal: ${GOAL_FRAMING[input.goal]}.`,
    ``,
    `Recent sessions:`,
    history,
    ``,
    `Recent best working sets:`,
    lifts,
    ``,
    `Plan the next session.`,
  ].join("\n");

  const result = await generateJson<{
    focus: string;
    rationale: string;
    exercises: { name: string; sets: number; reps: string; note: string }[];
  }>({
    system: TRAINING_SYSTEM,
    prompt,
    schema: TRAINING_SCHEMA,
    temperature: 0.6,
    maxOutputTokens: 4000,
  });

  if (!result.ok) return { ok: false, error: result.error };

  const exercises = (result.data.exercises ?? [])
    .slice(0, 8)
    .map((e) => ({
      name: String(e.name).slice(0, 60),
      sets: Math.min(10, Math.max(1, Math.round(e.sets))),
      reps: String(e.reps).slice(0, 16),
      note: String(e.note).slice(0, 120),
    }))
    .filter((e) => e.name.length > 1);

  if (exercises.length === 0) {
    return { ok: false, error: tAi("noSession") };
  }

  return {
    ok: true,
    data: {
      focus: String(result.data.focus).slice(0, 60) || "Next session",
      rationale: String(result.data.rationale).slice(0, 200),
      exercises,
    },
  };
}
