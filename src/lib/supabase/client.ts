import { createBrowserClient } from "@supabase/ssr";

import { assertConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/** Supabase client for Client Components. Reads the session from cookies. */
export function createClient() {
  assertConfigured();
  return createBrowserClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
