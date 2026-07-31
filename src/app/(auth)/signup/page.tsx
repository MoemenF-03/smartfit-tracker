import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { SignupForm } from "./signup-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("auth");
  return { title: t("createAccount") };
}

export default async function SignupPage() {
  const t = await getTranslations("auth");

  return (
    <div className="animate-fade-up">
      <div className="space-y-2">
        <p className="sf-eyebrow">{t("getStarted")}</p>
        <h1 className="font-display text-[30px] font-semibold leading-tight tracking-[-0.035em] text-fg">
          {t("createAccountTitle")}
        </h1>
        <p className="text-sm leading-relaxed text-fg-muted">{t("createAccountSubtitle")}</p>
      </div>

      <div className="mt-8">
        <SignupForm />
      </div>

      <p className="mt-8 text-center text-[13.5px] text-fg-muted">
        {t("alreadyTraining")}{" "}
        <Link
          href="/login"
          className="font-medium text-volt underline-offset-4 transition-colors hover:underline"
        >
          {t("signIn")}
        </Link>
      </p>
    </div>
  );
}
