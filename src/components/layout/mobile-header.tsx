import Link from "next/link";
import { Plus } from "lucide-react";

import { LogoMark } from "@/components/brand/logo";

/** Compact mobile header — brand on the left, the primary action on the right. */
export function MobileHeader({ monogram }: { monogram: string }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ink-950/85 px-4 backdrop-blur-xl lg:hidden">
      <Link href="/dashboard" className="flex items-center gap-2" aria-label="SmartFit Tracker home">
        <LogoMark className="size-6 text-volt" />
        <span className="font-display text-[14px] font-semibold tracking-tight">SmartFit</span>
      </Link>

      <div className="flex items-center gap-2">
        <Link
          href="/workouts/new"
          className="flex h-9 items-center gap-1.5 rounded-lg bg-volt px-3 text-[12.5px] font-semibold text-volt-ink"
        >
          <Plus className="size-3.5" aria-hidden="true" strokeWidth={2.5} />
          Workout
        </Link>
        <Link
          href="/profile"
          aria-label="Profile"
          className="grid size-9 place-items-center rounded-lg bg-volt/12 font-mono text-[11px] font-medium text-volt"
        >
          {monogram}
        </Link>
      </div>
    </header>
  );
}
