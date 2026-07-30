import Link from "next/link";

import { Logo, LogoMark } from "@/components/brand/logo";

const PILLARS = [
  {
    index: "01",
    title: "Every set, every session",
    body: "Live timer, inline set logging, and volume computed the moment you rack the bar.",
  },
  {
    index: "02",
    title: "Macros that come from you",
    body: "Mifflin-St Jeor BMR, your activity multiplier, your goal. Not a generic 2,000 kcal.",
  },
  {
    index: "03",
    title: "Proof that it's working",
    body: "Weight trend, calorie adherence, strength curves per lift. The numbers, plotted.",
  },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel — desktop only. The form is the whole story on mobile. */}
      <aside className="relative hidden overflow-hidden border-r border-line bg-ink-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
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
          <p className="sf-eyebrow mb-5">Train · Eat · Measure</p>
          <h1 className="font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.04em] text-fg">
            Progress isn&apos;t a feeling.
            <span className="block text-volt">It&apos;s a number.</span>
          </h1>
          <p className="mt-5 max-w-sm text-[15px] leading-relaxed text-fg-muted">
            SmartFit turns training and eating into one honest dataset — so the next session is
            informed by the last one, not guessed at.
          </p>

          <ul className="mt-10 space-y-6">
            {PILLARS.map((pillar) => (
              <li key={pillar.index} className="flex gap-4">
                <span className="font-mono text-[11px] leading-6 tracking-[0.14em] text-volt">
                  {pillar.index}
                </span>
                <div className="space-y-1">
                  <p className="text-[14px] font-medium leading-6 text-fg">{pillar.title}</p>
                  <p className="max-w-xs text-[13px] leading-relaxed text-fg-faint">
                    {pillar.body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 font-mono text-[11px] uppercase tracking-[0.18em] text-fg-faint">
          Built for people who log everything
        </p>
      </aside>

      <main className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="mb-10 flex items-center gap-2.5 lg:hidden">
            <LogoMark className="size-7 text-volt" />
            <span className="font-display text-[15px] font-semibold tracking-tight">SmartFit</span>
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
