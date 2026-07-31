import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("signIn") };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; confirmed?: string }>;
}) {
  const params = await searchParams;
  const t = await getTranslations("auth");

  return (
    <div className="animate-fade-up">
      <div className="space-y-2">
        <p className="sf-eyebrow">{t("welcomeBack")}</p>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.035em] text-fg">
          {t("signInTitle")}
        </h1>
        <p className="text-sm leading-relaxed text-fg-muted">{t("signInSubtitle")}</p>
      </div>

      {params.confirmed === "1" && (
        <p className="mt-6 rounded-xl border border-good/30 bg-good/10 px-4 py-3 text-[13px] text-fg">
          {t("emailConfirmed")}
        </p>
      )}

      <div className="mt-8">
        <LoginForm next={params.next} />
      </div>

      <p className="mt-8 text-center text-[13.5px] text-fg-muted">
        {t("newHere")}{" "}
        <Link
          href="/signup"
          className="font-medium text-volt underline-offset-4 transition-colors hover:underline"
        >
          {t("createAccount")}
        </Link>
      </p>
    </div>
  );
}
