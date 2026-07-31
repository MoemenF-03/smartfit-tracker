"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";

import { isActivePath, MOBILE_NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";

/**
 * Thumb-reachable tab bar. Sits above the home indicator on iOS via the
 * safe-area inset, and blurs the content passing underneath it.
 */
export function MobileNav() {
  const pathname = usePathname();
  const t = useTranslations("nav");

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-ink-950/85 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "var(--sf-safe-bottom)" }}
    >
      <ul className="flex items-stretch">
        {MOBILE_NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className="relative flex h-16 flex-col items-center justify-center gap-1"
              >
                {active && (
                  <motion.span
                    layoutId="mobile-active"
                    transition={{ type: "spring", stiffness: 460, damping: 36 }}
                    className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-volt"
                    aria-hidden="true"
                  />
                )}
                <item.icon
                  className={cn(
                    "size-[19px] transition-colors",
                    active ? "text-volt" : "text-fg-faint",
                  )}
                  strokeWidth={1.85}
                  aria-hidden="true"
                />
                <span
                  className={cn(
                    "text-[10.5px] font-medium transition-colors",
                    active ? "text-fg" : "text-fg-faint",
                  )}
                >
                  {t(`short.${item.key}`)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
