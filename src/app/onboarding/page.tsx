import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@/components/brand/logo";
import { TimezoneSync } from "@/components/layout/timezone-sync";
import { getTranslations } from "next-intl/server";

import { getProfile, requireUser } from "@/lib/auth";
import { firstName } from "@/lib/format";

import { OnboardingWizard } from "./onboarding-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("onboarding");
  return { title: t("setupTitle") };
}

export default async function OnboardingPage() {
  const t = await getTranslations("onboarding");
  const user = await requireUser();
  const profile = await getProfile(user.id);

  // Already through the wizard — no reason to see it twice.
  if (profile?.onboarded) redirect("/dashboard");

  const suggestedName =
    profile?.full_name ??
    (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "") ??
    "";

  return (
    <main className="relative flex min-h-dvh flex-col items-center px-5 py-10 sm:py-14">
      <TimezoneSync />

      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-[0.10]"
        style={{
          background: "radial-gradient(60% 100% at 50% 0%, #c6f24e 0%, transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="relative mb-12 flex w-full max-w-xl items-center justify-between">
        <Logo />
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-faint">
          {firstName(suggestedName) !== "athlete"
            ? t("setupHi", { name: firstName(suggestedName) })
            : t("setup")}
        </p>
      </div>

      <div className="relative flex w-full flex-1 justify-center">
        <OnboardingWizard initialName={suggestedName} />
      </div>
    </main>
  );
}
