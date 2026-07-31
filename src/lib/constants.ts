/**
 * Values shared by client and server code.
 *
 * Kept in its own module because anything that touches `next/headers` or
 * `server-only` cannot be imported from a Client Component — and the timezone
 * cookie is written on the client but read on the server.
 */

/** Browser UTC offset in minutes, written by `<TimezoneSync />`. */
export const TIMEZONE_COOKIE = "sf_tzo";

/**
 * Chosen UI language. Not httpOnly — it is display state, not a secret, and the
 * switcher writes it from the client exactly as TimezoneSync does.
 *
 * `samesite=lax` specifically matters for the Supabase confirmation email: that
 * link is a top-level GET, which Lax cookies ride along on, so the language
 * survives the trip out to the mail client and back into /auth/confirm.
 */
export const LOCALE_COOKIE = "sf_locale";
