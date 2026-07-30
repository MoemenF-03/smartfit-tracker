/**
 * Environment access.
 *
 * `NEXT_PUBLIC_*` values must be referenced as full literal property lookups so
 * Next.js can inline them into the client bundle — never destructured off
 * `process.env`.
 *
 * Nothing here throws at module load: a missing key routes the visitor to the
 * `/setup` screen instead of crashing the render, so `npm run dev` works on a
 * fresh clone before any credentials exist.
 */

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const rawSite = process.env.NEXT_PUBLIC_SITE_URL ?? "";

/** A value still holding its `.env.example` placeholder counts as unset. */
function real(value: string): string {
  const v = value.trim();
  return v === "" || v.startsWith("YOUR_") ? "" : v;
}

export const SUPABASE_URL = real(rawUrl);
export const SUPABASE_ANON_KEY = real(rawKey);

/** True once both Supabase values are present and look plausible. */
export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("http") && SUPABASE_ANON_KEY.length > 20;

/** Absolute origin, used to build email-confirmation redirect links. */
export function siteUrl(): string {
  const explicit = real(rawSite);
  if (explicit) return explicit.replace(/\/$/, "");
  // Vercel injects this automatically on preview + production deployments.
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

/** Guard for the two client factories — unreachable while middleware is active. */
export function assertConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured. Copy .env.example to .env.local and set " +
        "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
}
