"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { TIMEZONE_COOKIE } from "@/lib/constants";

/**
 * Publishes the browser's UTC offset so the server knows what "today" means.
 *
 * Without this, a session logged at 9pm in Sydney would land on the previous
 * calendar day for a server running in UTC. Writes the cookie once, then asks
 * for a soft refresh so the current page re-renders against the real date.
 */
export function TimezoneSync() {
  const router = useRouter();

  useEffect(() => {
    const offset = String(new Date().getTimezoneOffset());
    const existing = document.cookie.match(
      new RegExp(`(?:^|; )${TIMEZONE_COOKIE}=(-?\\d+)`),
    )?.[1];

    if (existing === offset) return;

    document.cookie = `${TIMEZONE_COOKIE}=${offset};path=/;max-age=31536000;samesite=lax`;
    router.refresh();
  }, [router]);

  return null;
}
