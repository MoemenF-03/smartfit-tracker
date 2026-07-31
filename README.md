# SmartFit Tracker

Training and nutrition tracking for people who log everything. Workouts with a
live timer and computed volume, nutrition against macros derived from your own
Mifflin-St Jeor numbers, and charts that answer one question: is the plan
working?

**Stack** — Next.js 15 (App Router, RSC + Server Actions) · TypeScript strict ·
Tailwind CSS v4 · Supabase (Postgres + Auth + Row Level Security) · Framer
Motion · hand-rolled SVG chart kit. Deploys free on Vercel + Supabase.

---

## SETUP & RUN GUIDE

### STEP 1 — Manual things to do, in order

**1. Create a Supabase project**

- Go to [supabase.com](https://supabase.com) and sign in (GitHub login is quickest).
- Click **New project**.
- Name it `smartfit`, generate a database password (save it in your password
  manager — you won't need it for this app, but you will if you ever connect
  directly), pick the region closest to you, and click **Create new project**.
- Wait ~2 minutes while it provisions.

**2. Create the database tables**

- In the left sidebar click **SQL Editor** (the `>_` icon), then **New query**.
- Open `supabase/schema.sql` from this repo, copy the **entire** file, paste it
  into the editor.
- Click **Run** (or Ctrl+Enter). You should see *Success. No rows returned.*
- This creates 13 tables, all the Row Level Security policies, and the trigger
  that provisions a profile row on signup. It is safe to re-run.
- **Already set this project up before?** `schema.sql` skips tables that exist,
  so run the migrations in `supabase/migrations/` too, in numeric order —
  `002_ai_food_cache.sql` then `003_templates_and_review.sql` (workout and meal
  templates, per-exercise rest targets, meal quantity, stored AI reviews). Both
  are idempotent. A brand-new project needs only `schema.sql`.

**3. Copy your API credentials**

- Left sidebar → **Project Settings** (gear icon at the bottom) → **API**.
- You need two values from this page:
  - **Project URL** — under *Project URL*, looks like `https://abcdefgh.supabase.co`
  - **anon public key** — under *Project API keys*, the row labelled `anon` /
    `publishable`. It's a long string starting `eyJhbGciOi…`. Click the copy icon.
  - ⚠️ Do **not** use the `service_role` key. It bypasses Row Level Security and
    must never reach a browser.

**4. Paste them into `.env.local`**

- Open `.env.local` in the project root (it already exists, pre-filled with
  placeholders) and replace the two `YOUR_…` values:

  ```
  NEXT_PUBLIC_SUPABASE_URL=https://abcdefgh.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…
  NEXT_PUBLIC_SITE_URL=http://localhost:3000
  ```

**5. Point Supabase Auth at your app**

- Left sidebar → **Authentication** → **URL Configuration**.
- Set **Site URL** to `http://localhost:3000`.
- Under **Redirect URLs**, click *Add URL* and add `http://localhost:3000/**`.
- Click **Save**.

**6. (Recommended for local testing) Turn off email confirmation**

By default Supabase emails a confirmation link before a new account can sign in,
and the built-in mailer is rate-limited to a handful of messages an hour.

- Left sidebar → **Authentication** → **Sign In / Providers** → **Email**.
- Toggle **Confirm email** *off* and save.

You can sign up and be in the app instantly. Leave it **on** for production —
the app handles both cases (it shows a "check your email" screen and the
`/auth/confirm` route lands the link correctly).

### STEP 2 — Commands to run, in order

```bash
cd smartfit-tracker
npm install
npm run dev
```

That's it. There is no build step, migration CLI, or seed script to run.

Other commands available:

```bash
npm run typecheck   # tsc --noEmit, strict
npm run build       # production build
npm start           # serve the production build (after npm run build)
```

### STEP 3 — How to run and verify

1. Run `npm run dev`.
2. Open **http://localhost:3000**.
3. What you should see, in order:
   - You land on **/login** (a split screen: brand panel left, form right — on a
     phone, just the form).
   - If you instead see a **"Setup required"** checklist, `.env.local` isn't
     filled in or the dev server wasn't restarted after editing it. Env vars are
     read at boot — stop the server with Ctrl+C and run `npm run dev` again.
4. Click **Create an account**, enter a name, email and a password of at least 8
   characters.
5. You land in the **onboarding wizard** — five steps: name/age/sex → height and
   weight → activity level → goal → your calculated plan. The final step shows
   your BMR, TDEE, calorie target and macro split before you commit.
6. Click **Start tracking** and you arrive at the **dashboard**, with your
   calorie ring at 0 and empty states everywhere.
7. Verify it works end to end:
   - **Start workout** → add an exercise → fill in weight and reps → *Finish*.
     The session detail page shows volume, sets, reps and duration.
   - **Nutrition** → *Add* under Breakfast → pick a food from the search list →
     *Save meal*. The ring on the dashboard moves.
   - **Profile** → change your body weight → *Save changes*. Every target
     recalculates and a weigh-in is logged for today.
   - **Analytics** → your first data points appear in the charts.

---

## Optional: AI features (free)

Two features light up when a Gemini key is present, and stay hidden when it isn't —
the app is fully usable without them.

- **Nutrition estimation** — type what you ate and the weight, get macros filled in.
- **Coaching suggestions** — meals that fit your remaining macros; a next training
  session based on what you've trained recently.

**Setup**

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) → **Create API key**. Free, no card.
2. Put it in `.env.local` (and Vercel's env vars for production):
   ```
   GEMINI_API_KEY=AIza…
   ```
3. In the Supabase SQL Editor, run `supabase/migrations/002_ai_food_cache.sql`
   and then `supabase/migrations/003_templates_and_review.sql` — unless you
   created the project from the current `schema.sql`, which already has both.
4. Restart the dev server.

**How it stays inside the free tier.** Food macros are cached *per 100 g* and
shared across all users, so "chicken breast" is looked up once ever and then
scaled to any quantity. Most lookups never reach the API.

**Privacy — read this before enabling.** On Google's *free* tier, submitted
content may be used to improve their models and can be reviewed by humans. The
code is written around that: nutrition lookups send only a food name, and
coaching prompts send only derived numbers (remaining macros, exercise names,
relative day offsets like "3d ago"). No name, email, user id or date of birth is
ever sent. If that's still not acceptable for your users, don't set the key —
everything else works.

`GEMINI_API_KEY` has no `NEXT_PUBLIC_` prefix on purpose: it is server-only and
never reaches the browser.

**Accuracy.** LLM macro estimates are approximations, not label readings. The
app labels them as estimates, flags low-confidence answers, sanity-checks the
numbers (macro mass ≤ 100 g, calories reconciled against 4/4/9) before caching,
and always leaves the fields editable before saving. Treat them as a fast first
draft, not a source of truth.

---

## Deploying free

1. Push this folder to a GitHub repo.
2. Go to [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo.
3. Under **Environment Variables**, add all three keys from your `.env.local`,
   but set `NEXT_PUBLIC_SITE_URL` to your Vercel URL
   (e.g. `https://smartfit-tracker.vercel.app`).
4. Deploy.
5. Back in Supabase → **Authentication → URL Configuration**, set **Site URL** to
   your Vercel URL and add `https://your-app.vercel.app/**` to **Redirect URLs**.

Both tiers are free and comfortably cover ~100 users.

---

## How it's put together

```
src/
  app/
    (auth)/            login, signup, and the shared brand-panel layout
    (app)/             everything behind auth — shares the nav shell
      dashboard/       calorie ring, goal status, week load, weight trend
      workouts/        history · new (live timer) · [id] detail · progress
      nutrition/       day view with date navigator, meals, weekly adherence
      analytics/       4 charts + personal records
      goals/           the calculation chain, goal switcher, history
      profile/         stats editor, weigh-in log, account
    auth/confirm/      email confirmation landing (handles both link formats)
    onboarding/        five-step setup wizard
    setup/             pre-credentials checklist
  components/
    charts/            hand-rolled SVG: line, bar, stacked area, ring, meters
    ui/                button, field, card, modal, toast, skeleton, empty state
    dashboard|nutrition|workouts|goals|profile|analytics|layout|brand/
  lib/
    fitness.ts         BMR / TDEE / targets / macros — the only source of truth
    queries.ts         server-only reads     aggregate.ts  pure derivations
    supabase/          browser · server · middleware clients
    auth.ts            requireUser / requireOnboardedProfile guards
    dates.ts           timezone-correct "today"
supabase/
  schema.sql           the entire database, idempotent — the fresh-install path
  migrations/          the same objects as deltas, for a project set up earlier
```

**Security.** The browser only ever holds the public `anon` key. Every table has
Row Level Security enabled with a policy scoped to `auth.uid()`, so a user
physically cannot read another user's rows — the app never has to filter by user
id for correctness. Middleware revalidates the JWT on every request and redirects
anonymous traffic before a page renders.

**Timezones.** The server runs in UTC; "today" for a lifter in Sydney is a
different calendar day. A tiny client component publishes the browser's UTC
offset to a cookie, and every server-side date derives from it.

**The chart palette is not decorative.** The three macro hues are a categorical
palette validated for colour-vision deficiency against the `#101114` card
surface (worst adjacent CVD ΔE 13.2, normal-vision ΔE 19.3, all ≥ 3:1 contrast).
Every chart also carries a legend or direct labels, so colour is never the only
channel carrying meaning. Don't "brighten" those three values without
re-validating them.

## The science

All of it lives in `src/lib/fitness.ts`.

| Quantity | Formula |
|---|---|
| BMR (male) | `(10 × kg) + (6.25 × cm) − (5 × age) + 5` |
| BMR (female) | `(10 × kg) + (6.25 × cm) − (5 × age) − 161` |
| TDEE | `BMR × 1.2 / 1.375 / 1.55 / 1.725 / 1.9` |
| Bulking | `TDEE + 300` |
| Shredding | `TDEE − 500` |
| Maintenance | `TDEE` |
| Protein | `2 g × bodyweight kg` (× 4 kcal) |
| Fats | `25% of target kcal ÷ 9` |
| Carbs | `remaining kcal ÷ 4` |

Two extras used for training analysis: session **volume** is `Σ reps × weight`,
and **estimated 1RM** uses Epley (`weight × (1 + reps ÷ 30)`) so a heavy triple
and a light set of twenty are comparable on the same strength curve.
