/**
 * Values shared by client and server code.
 *
 * Kept in its own module because anything that touches `next/headers` or
 * `server-only` cannot be imported from a Client Component — and the timezone
 * cookie is written on the client but read on the server.
 */

/** Browser UTC offset in minutes, written by `<TimezoneSync />`. */
export const TIMEZONE_COOKIE = "sf_tzo";
