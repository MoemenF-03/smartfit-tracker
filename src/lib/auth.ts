import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import type { CompleteProfile, Profile } from "@/lib/types";
import { isCompleteProfile } from "@/lib/types";

/**
 * The signed-in user, or a redirect to /login.
 *
 * Middleware already blocks anonymous requests; this exists so pages get a
 * non-null `User` without a `!` assertion, and as defence in depth if the
 * matcher ever stops covering a route.
 */
export async function requireUser(): Promise<User> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return user;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Failed to load profile:", error.message);
    return null;
  }
  return data as Profile | null;
}

/**
 * A user plus a fully-onboarded profile. Anyone who has not finished the
 * wizard is sent to it — this is what guarantees every page downstream can
 * compute BMR/TDEE without null checks.
 */
export async function requireOnboardedProfile(): Promise<{
  user: User;
  profile: CompleteProfile;
}> {
  const user = await requireUser();
  const profile = await getProfile(user.id);

  if (!profile || !profile.onboarded || !isCompleteProfile(profile)) {
    redirect("/onboarding");
  }

  return { user, profile };
}
