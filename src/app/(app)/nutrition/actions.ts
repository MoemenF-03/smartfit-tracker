"use server";

import { caloriesFromMacros } from "@/lib/fitness";
import { revalidateNutrition } from "@/lib/revalidate";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult, MealType } from "@/lib/types";
import {
  hasErrors,
  optionalNullableNumber,
  optionalNumber,
  requiredDate,
  requiredEnum,
  requiredNumber,
  requiredText,
  type FieldErrors,
} from "@/lib/validation";

const MEAL_TYPE_VALUES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export async function addMeal(formData: FormData): Promise<ActionResult> {
  const errors: FieldErrors = {};

  const name = requiredText(formData, "name", errors, "Meal name", 80);
  const type = requiredEnum(formData, "type", errors, "Meal type", MEAL_TYPE_VALUES);
  const loggedOn = requiredDate(formData, "logged_on", errors, "Date");
  const protein = optionalNumber(formData, "protein_g", errors, "Protein", 0, 2000);
  const carbs = optionalNumber(formData, "carbs_g", errors, "Carbs", 0, 2000);
  const fats = optionalNumber(formData, "fats_g", errors, "Fats", 0, 2000);
  // Blank must stay null rather than 0 — "didn't weigh it" is not "0 g", and 0
  // fails the column's `> 0` check.
  const quantityG = optionalNullableNumber(
    formData,
    "quantity_g",
    errors,
    "Quantity",
    1,
    5000,
    " g",
  );
  const caloriesRaw = formData.get("calories");
  const caloriesProvided = typeof caloriesRaw === "string" && caloriesRaw.trim() !== "";
  const calories = caloriesProvided
    ? requiredNumber(formData, "calories", errors, "Calories", 0, 20000, " kcal")
    : caloriesFromMacros({ proteinG: protein, carbsG: carbs, fatsG: fats });

  if (hasErrors(errors)) {
    return { ok: false, error: "Check the highlighted fields.", fieldErrors: errors };
  }

  // Quantity deliberately does not count here: 250 g of something with no macros
  // on it is still a row that tracks nothing.
  if (calories === 0 && protein === 0 && carbs === 0 && fats === 0) {
    return {
      ok: false,
      error: "Add at least a calorie figure or one macro — an empty meal tracks nothing.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Your session expired. Sign in again." };

  const { error } = await supabase.from("meals").insert({
    user_id: user.id,
    name,
    type,
    calories,
    protein_g: protein,
    carbs_g: carbs,
    fats_g: fats,
    // Recorded, never used to re-derive the macros above. Scaling a preset and
    // then hand-correcting one figure is a normal thing to do, and a server-side
    // re-derivation would throw that correction away with no feedback. NULL when
    // the user did not weigh it.
    quantity_g: quantityG,
    logged_on: loggedOn,
  });

  if (error) return { ok: false, error: `Could not save the meal: ${error.message}` };

  revalidateNutrition();
  return { ok: true };
}

export async function deleteMeal(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("meals").delete().eq("id", id);

  if (error) return { ok: false, error: `Could not delete the meal: ${error.message}` };

  revalidateNutrition();
  return { ok: true };
}
