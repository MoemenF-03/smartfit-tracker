import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import { getLocale, getTranslations } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";

import { ToastProvider } from "@/components/ui/toast";
import { DEFAULT_LOCALE, isLocale, LOCALE_DIR } from "@/lib/locale";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const interTight = Inter_Tight({
  subsets: ["latin"],
  variable: "--font-inter-tight",
  weight: ["500", "600", "700"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500"],
  display: "swap",
});

/**
 * Inter and JetBrains Mono carry no Arabic glyphs — without this, an Arabic UI
 * falls back to whatever the OS picks and the whole design language breaks.
 *
 * The variable is always attached to <html>, but globals.css only promotes it
 * to --font-sans/--font-display/--font-mono under [lang="ar"]. Loading it
 * unconditionally costs English users one extra woff2 subset request; making it
 * conditional would mean two divergent <html> trees, which is a worse trade for
 * ~30 KB.
 */
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-arabic",
  weight: ["400", "500", "600"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  // The brand strings stay literal in every locale; only the prose is translated.
  const t = await getTranslations("app");
  return {
    title: {
      default: "SmartFit Tracker",
      template: "%s · SmartFit Tracker",
    },
    description: t("description"),
    applicationName: "SmartFit Tracker",
    appleWebApp: { capable: true, title: "SmartFit", statusBarStyle: "black-translucent" },
  };
}

export const viewport: Viewport = {
  themeColor: "#0a0b0d",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const active = await getLocale();
  const locale = isLocale(active) ? active : DEFAULT_LOCALE;

  return (
    <html
      lang={locale}
      dir={LOCALE_DIR[locale]}
      className={`${inter.variable} ${interTight.variable} ${jetbrains.variable} ${plexArabic.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-ink-950 antialiased">
        <NextIntlClientProvider>
          <ToastProvider>{children}</ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
