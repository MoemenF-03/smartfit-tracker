/**
 * Cache invalidation, shared across every server action.
 *
 * This is a plain module and NOT a `"use server"` file on purpose: a
 * `"use server"` file may only export async functions, so an action file cannot
 * share its module-local helper with another action file, and making the helper
 * async to satisfy that rule would publish it as a callable POST endpoint. A
 * plain module imported by both is the only way to keep one list of paths.
 *
 * Each function names a *feature*, not a route, so adding a screen to a feature
 * is a one-line change here rather than a hunt through the action files.
 */

import { revalidatePath } from "next/cache";

/** A meal was added, edited or removed. */
export function revalidateNutrition(): void {
  revalidatePath("/nutrition");
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
}

/**
 * A session was saved or deleted. `/workouts/templates` is included because
 * saving a session started from a template bumps its use_count and last_used_on,
 * which that screen displays.
 */
export function revalidateWorkouts(): void {
  revalidatePath("/workouts");
  revalidatePath("/workouts/templates");
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
}

/** A workout template was created, edited, duplicated or deleted. */
export function revalidateWorkoutTemplates(): void {
  revalidatePath("/workouts/templates");
  revalidatePath("/workouts");
}

/** A meal template was created, edited or deleted. */
export function revalidateMealTemplates(): void {
  revalidatePath("/nutrition/templates");
  revalidatePath("/nutrition");
}

/** A coaching review was generated. It is rendered on both surfaces. */
export function revalidateReviews(): void {
  revalidatePath("/dashboard");
  revalidatePath("/analytics");
}
