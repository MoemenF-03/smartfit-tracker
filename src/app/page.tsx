import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

/**
 * Root is a switch, not a page: signed-in athletes land on the dashboard,
 * everyone else on the login screen. Middleware already covers the anonymous
 * case; this keeps the behaviour explicit and correct if it ever changes.
 */
export default async function RootPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  redirect(user ? "/dashboard" : "/login");
}
