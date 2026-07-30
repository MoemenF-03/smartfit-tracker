import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

import { assertConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 *
 * Must be created per-request (never hoisted to a module singleton) because it
 * closes over that request's cookie jar.
 */
export async function createClient() {
  // Touch cookies() first: it is what marks the route dynamic. If the config
  // guard threw ahead of it, Next would still treat the page as static and try
  // to prerender it at build time.
  const cookieStore = await cookies();
  assertConfigured();

  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot set cookies. Middleware already refreshed
          // the session for this request, so this is safe to ignore.
        }
      },
    },
  });
}
