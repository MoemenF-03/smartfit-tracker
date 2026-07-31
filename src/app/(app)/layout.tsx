import { MobileHeader } from "@/components/layout/mobile-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { Sidebar } from "@/components/layout/sidebar";
import { TimezoneSync } from "@/components/layout/timezone-sync";
import { getTranslations } from "next-intl/server";

import { requireOnboardedProfile } from "@/lib/auth";
import { goalMeta } from "@/lib/fitness";
import { firstName, initials } from "@/lib/format";

/**
 * Every page in this group renders one specific athlete's private data, so
 * none of it may ever be prerendered or shared from a cache.
 */
export const dynamic = "force-dynamic";

/**
 * The application shell.
 *
 * Every route inside this group is guaranteed a signed-in user with a complete
 * profile — `requireOnboardedProfile` redirects anyone else — so feature pages
 * never have to null-check the stats they calculate from.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireOnboardedProfile();
  const tg = await getTranslations("goals");

  const monogram = initials(profile.full_name, profile.email ?? user.email);
  const goal = goalMeta(profile.goal);

  return (
    <div className="min-h-dvh">
      <TimezoneSync />

      <Sidebar
        name={profile.full_name ?? firstName(profile.full_name)}
        monogram={monogram}
        goalLabel={`${tg(goal.value)} · ${tg(`${goal.value}Tagline`)}`}
      />

      <MobileHeader monogram={monogram} />

      <div className="lg:ps-[248px]">
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-10 lg:pb-14 lg:pt-10">
          {children}
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
