"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";

import { getToday } from "@/lib/dates";
import type { ActivityLevel, Gender } from "@/lib/fitness";
import { snapshotPlan } from "@/lib/plan";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, Profile } from "@/lib/types";
import {
  hasErrors,
  optionalText,
  requiredDate,
  requiredEnum,
  requiredNumber,
  requiredText,
  type FieldErrors,
} from "@/lib/validation";

const GENDERS: Gender[] = ["male", "female"];
const LEVELS: ActivityLevel[] = ["sedentary", "light", "moderate", "very", "extra"];

export interface ProfileFormState {
  ok?: boolean;
  error?: string;
  fieldErrors?: FieldErrors;
  /** Incremented on every submit so the client can react to repeat successes. */
  nonce?: number;
}

function revalidateEverything() {
  revalidatePath("/", "layout");
}

/**
 * Updates physical stats and re-derives the plan.
 *
 * Weight is the one stat that also belongs in a time series, so a change here
 * writes today's weigh-in too — otherwise the trend chart would silently
 * disagree with the profile.
 */
export async function updateProfile(
  prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const errors: FieldErrors = {};
  const nonce = (prev.nonce ?? 0) + 1;
  const [v, f] = await Promise.all([getTranslations("validation"), getTranslations("fields")]);

  const fullName = requiredText(formData, "full_name", errors, v, f("name"), 80);
  const age = requiredNumber(formData, "age", errors, v, f("age"), 13, 100, f("years"));
  const gender = requiredEnum(formData, "gender", errors, v, f("gender"), GENDERS);
  const heightCm = requiredNumber(formData, "height_cm", errors, v, f("height"), 100, 250, f("cm"));
  const weightKg = requiredNumber(formData, "weight_kg", errors, v, f("weight"), 30, 300, f("kg"));
  const activityLevel = requiredEnum(
    formData,
    "activity_level",
    errors,
    v,
    f("activityLevel"),
    LEVELS,
  );

  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors, nonce };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "sessionExpired", nonce };

  const { data: existing } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  const previous = existing as Profile | null;

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      age: Math.round(age),
      gender,
      height_cm: heightCm,
      weight_kg: weightKg,
      activity_level: activityLevel,
    })
    .eq("id", user.id);

  if (error) return { ok: false, error: "saveFailed", nonce };

  if (!previous || Number(previous.weight_kg) !== weightKg) {
    const today = await getToday();
    await supabase
      .from("weight_logs")
      .upsert(
        { user_id: user.id, weight_kg: weightKg, logged_on: today },
        { onConflict: "user_id,logged_on" },
      );
  }

  await snapshotPlan(
    { age, gender, heightCm, weightKg, activityLevel },
    previous?.goal ?? "maintenance",
  );

  revalidateEverything();
  return { ok: true, nonce };
}

/** Adds or replaces a weigh-in for a given day. */
export async function addWeightLog(formData: FormData): Promise<ActionResult> {
  const errors: FieldErrors = {};
  const [v, f] = await Promise.all([getTranslations("validation"), getTranslations("fields")]);
  const weightKg = requiredNumber(formData, "weight_kg", errors, v, f("weight"), 30, 300, f("kg"));
  const loggedOn = requiredDate(formData, "logged_on", errors, v, f("date"));
  const note = optionalText(formData, "note", 140);

  if (hasErrors(errors)) {
    return { ok: false, error: "checkFields", fieldErrors: errors };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "sessionExpired" };

  const { error } = await supabase
    .from("weight_logs")
    .upsert(
      { user_id: user.id, weight_kg: weightKg, logged_on: loggedOn, note },
      { onConflict: "user_id,logged_on" },
    );

  if (error) return { ok: false, error: "saveFailed" };

  // Today's weigh-in is the number every calculation should now use.
  const today = await getToday();
  if (loggedOn === today) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    const typed = profile as Profile | null;

    await supabase.from("profiles").update({ weight_kg: weightKg }).eq("id", user.id);

    if (typed?.age && typed.gender && typed.height_cm && typed.activity_level) {
      await snapshotPlan(
        {
          age: typed.age,
          gender: typed.gender,
          heightCm: Number(typed.height_cm),
          weightKg,
          activityLevel: typed.activity_level,
        },
        typed.goal,
      );
    }
  }

  revalidateEverything();
  return { ok: true };
}

export async function deleteWeightLog(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("weight_logs").delete().eq("id", id);

  if (error) return { ok: false, error: "deleteFailed" };

  revalidateEverything();
  return { ok: true };
}
