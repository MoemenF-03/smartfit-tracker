import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Logo, LogoMark } from "@/components/brand/logo";
import { LanguageSwitcher } from "@/components/layout/language-switcher";

/** Message-key stems for the three selling points; copy lives in the catalogs. */
const PILLAR_KEYS = ["one", "two", "three"] as const;

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth.pillars");

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel — desktop only. The form is the whole story on mobile. */}
      <aside className="relative hidden overflow-hidden border-e border-line bg-ink-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        {/*
         * The decorative geometry below stays physically positioned on purpose:
         * the enclosing grid already mirrors the whole panel in RTL, and the
         * composition was balanced by eye rather than derived.
         */}
        <div
          className="pointer-events-none absolute -left-40 -top-40 size-[36rem] rounded-full opacity-[0.14] blur-3xl"
          style={{ background: "radial-gradient(circle, #c6f24e 0%, transparent 62%)" }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-56 -right-24 size-[34rem] rounded-full opacity-[0.10] blur-3xl"
          style={{ background: "radial-gradient(circle, #3987e5 0%, transparent 62%)" }}
          aria-hidden="true"
        />

        {/* Concentric rings echo the calorie ring at architectural scale. */}
        <div
          className="pointer-events-none absolute -right-52 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        >
          {[520, 400, 280, 160].map((size, index) => (
            <div
              key={size}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line"
              style={{ width: size, height: size, opacity: 1 - index * 0.18 }}
            />
          ))}
        </div>

        <Link href="/" className="relative z-10 w-fit">
          <Logo />
        </Link>

        <div className="relative z-10 max-w-md">
          <p className="sf-eyebrow mb-5">{t("eyebrow")}</p>
          <h1 className="font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.04em] text-fg">
            {t("headlineA")}
            <span className="block text-volt">{t("headlineB")}</span>
          </h1>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-fg-muted">{t("lede")}</p>

          <ul className="mt-10 space-y-6">
            {PILLAR_KEYS.map((key, index) => (
              <li key={key} className="flex gap-4">
                <span className="sf-tabular font-mono text-[11px] leading-6 tracking-[0.14em] text-volt">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="space-y-1">
                  <p className="text-[14px] font-medium leading-6 text-fg">{t(`${key}Title`)}</p>
                  <p className="max-w-xs text-[13px] leading-relaxed text-fg-faint">
                    {t(`${key}Body`)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 font-mono text-[11px] uppercase tracking-[0.18em] text-fg-faint">
          {t("footer")}
        </p>
      </aside>

      <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 flex items-center justify-between gap-3">
            <Link href="/" className="flex items-center gap-2.5 lg:hidden">
              <LogoMark className="size-7 text-volt" />
              <span className="font-display text-[15px] font-semibold tracking-tight">
                SmartFit
              </span>
            </Link>
            <LanguageSwitcher className="ms-auto" />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
