import { NextResponse, type NextRequest } from "next/server";

import { LOCALE_COOKIE } from "@/lib/constants";
import { isSupabaseConfigured } from "@/lib/env";
import { DEFAULT_LOCALE, isLocale, negotiateLocale, type Locale } from "@/lib/locale";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Locale resolution runs FIRST and is a pure function of the request's cookies
 * and headers — it never touches Supabase.
 *
 * Placing it above the `isSupabaseConfigured` branch means /setup gets a locale
 * too. Critically, nothing here is awaited between `getUser()` and the redirect
 * decisions inside `updateSession()`: that file is not modified at all, so the
 * `?next=` round trip, the /dashboard bounce and the /auth/confirm callback
 * keep working exactly as before.
 */
function resolveLocale(request: NextRequest): { locale: Locale; isNew: boolean } {
  const stored = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(stored)) return { locale: stored, isNew: false };

  // First visit: honour the browser's preference, then persist it so the choice
  // is stable rather than shifting with whatever header arrives next.
  return { locale: negotiateLocale(request.headers.get("accept-language")), isNew: true };
}

/** Persist the locale onto whatever response the auth layer produced. */
function withLocaleCookie(
  response: NextResponse,
  locale: Locale,
  isNew: boolean,
): NextResponse {
  if (!isNew) return response;
  response.cookies.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 31_536_000,
    sameSite: "lax",
  });
  return response;
}

export async function middleware(request: NextRequest) {
  const { locale, isNew } = resolveLocale(request);

  // `i18n/request.ts` reads the cookie off the incoming request, so a first
  // visit also needs it visible to THIS render, not just the next one.
  if (isNew) request.cookies.set(LOCALE_COOKIE, locale);

  // Before credentials exist, every route funnels to the setup checklist rather
  // than throwing an opaque Supabase error at the user.
  if (!isSupabaseConfigured) {
    if (request.nextUrl.pathname === "/setup") {
      return withLocaleCookie(NextResponse.next({ request }), locale, isNew);
    }
    const url = request.nextUrl.clone();
    url.pathname = "/setup";
    url.search = "";
    return withLocaleCookie(NextResponse.redirect(url), locale, isNew);
  }

  return withLocaleCookie(await updateSession(request), locale, isNew);
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and image files — auth cookies only need
     * refreshing on real navigations and data requests.
     */
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
