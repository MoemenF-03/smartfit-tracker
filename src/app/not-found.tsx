import { Compass } from "lucide-react";
import { useTranslations } from "next-intl";

import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  const t = useTranslations("ui");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="relative">
        <div className="absolute -inset-6 rounded-full border border-line/70" aria-hidden="true" />
        <div className="absolute -inset-3 rounded-full border border-line" aria-hidden="true" />
        <div className="relative grid size-12 place-items-center rounded-full border border-line-strong bg-ink-900">
          <Compass className="size-5 text-fg-muted" aria-hidden="true" strokeWidth={1.75} />
        </div>
      </div>

      <p className="sf-eyebrow mt-9">{t("error404")}</p>
      <h1 className="mt-3 font-display text-[26px] font-semibold tracking-[-0.03em] text-fg">
        {t("notFoundTitle")}
      </h1>
      <p className="mt-2.5 text-[13.5px] leading-relaxed text-fg-muted">
        {t("notFoundBody")}
      </p>

      <div className="mt-7 flex gap-2">
        <ButtonLink href="/dashboard">{t("backToDashboard")}</ButtonLink>
        <ButtonLink href="/workouts" variant="secondary">
          {t("viewWorkouts")}
        </ButtonLink>
      </div>
    </main>
  );
}
