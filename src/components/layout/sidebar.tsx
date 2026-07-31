"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { ChevronRight, Plus } from "lucide-react";

import { Logo } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { isActivePath, NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Desktop navigation rail. */
export function Sidebar({
  name,
  monogram,
  goalLabel,
}: {
  name: string;
  monogram: string;
  goalLabel: string;
}) {
  const pathname = usePathname();
  const t = useTranslations("nav");
  const tc = useTranslations("common");

  return (
    <aside className="fixed inset-y-0 start-0 z-40 hidden w-[248px] flex-col border-e border-line bg-ink-900 lg:flex">
      <div className="px-5 py-6">
        <Link href="/dashboard" aria-label={tc("home")}>
          <Logo />
        </Link>
      </div>

      <div className="px-4 pb-4">
        <Link
          href="/workouts/new"
          className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-volt text-[13px] font-semibold text-volt-ink transition-colors hover:bg-[#d3fb63]"
        >
          <Plus className="size-4" aria-hidden="true" strokeWidth={2.5} />
          {t("startWorkout")}
        </Link>
      </div>

      <nav className="flex-1 space-y-0.5 px-3" aria-label={t("main")}>
        {NAV_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-colors",
                active ? "text-fg" : "text-fg-muted hover:bg-ink-850 hover:text-fg",
              )}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl border border-line-strong bg-ink-800"
                  aria-hidden="true"
                />
              )}
              <item.icon
                className={cn("relative size-[17px]", active && "text-volt")}
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <span className="relative">{t(item.key)}</span>
            </Link>
          );
        })}
      </nav>

      <div className="px-3 pb-1">
        <LanguageSwitcher className="w-full justify-center" />
      </div>

      <Link
        href="/profile"
        className="m-3 flex items-center gap-3 rounded-xl border border-line bg-ink-850 p-3 transition-colors hover:border-line-strong hover:bg-ink-800"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-volt/12 font-mono text-[12px] font-medium text-volt">
          {monogram}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-fg">{name}</span>
          <span className="block truncate text-[11.5px] text-fg-faint">{goalLabel}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-fg-faint" aria-hidden="true" />
      </Link>
    </aside>
  );
}
