-- ===========================================================================
-- SmartFit Tracker — complete database schema
-- ---------------------------------------------------------------------------
-- Paste this entire file into the Supabase SQL Editor and press RUN.
-- It is idempotent: safe to run more than once.
--
-- Security model: every table carries a `user_id` and is protected by Row
-- Level Security so a user can only ever read/write their own rows. The
-- browser only ever holds the public "anon" key — RLS is what keeps data
-- private, so none of these policies are optional.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$ begin
  create type gender_type as enum ('male', 'female');
exception when duplicate_object then null; end $$;

do $$ begin
  create type activity_level as enum ('sedentary', 'light', 'moderate', 'very', 'extra');
exception when duplicate_object then null; end $$;

do $$ begin
  create type goal_type as enum ('bulking', 'shredding', 'maintenance');
exception when duplicate_object then null; end $$;

do $$ begin
  create type meal_type as enum ('breakfast', 'lunch', 'dinner', 'snack');
exception when duplicate_object then null; end $$;

do $$ begin
  create type meal_template_kind as enum ('meal', 'day');
exception when duplicate_object then null; end $$;

do $$ begin
  create type ai_review_status as enum ('ready', 'insufficient');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- Shared trigger: keep `updated_at` honest
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user, holds physical stats + current goal
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  email          text,
  full_name      text,
  age            integer     check (age between 13 and 100),
  gender         gender_type,
  height_cm      numeric(5, 1) check (height_cm between 100 and 250),
  weight_kg      numeric(5, 1) check (weight_kg between 30 and 300),
  activity_level activity_level,
  goal           goal_type   not null default 'maintenance',
  onboarded      boolean     not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- weight_logs — body weight history (one entry per day, upsert-friendly)
-- ---------------------------------------------------------------------------
create table if not exists public.weight_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  weight_kg  numeric(5, 1) not null check (weight_kg between 30 and 300),
  logged_on  date not null default current_date,
  note       text,
  created_at timestamptz not null default now(),
  unique (user_id, logged_on)
);

create index if not exists weight_logs_user_date_idx
  on public.weight_logs (user_id, logged_on desc);

-- ---------------------------------------------------------------------------
-- workout_templates — reusable session blueprints ("Leg Day")
-- Declared ahead of workout_sessions because that table's template_id column
-- references it; everything else in this file is in dependency order too.
-- ---------------------------------------------------------------------------
create table if not exists public.workout_templates (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 60),
  notes        text,
  -- Maintained by bump_template_usage() when a session started from this
  -- template is saved. Display and sorting only; never a source of truth.
  last_used_on date,
  use_count    integer not null default 0 check (use_count >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- One "Leg Day" per user. lower()/btrim() are IMMUTABLE, so the expression
-- index is legal. A duplicate raises SQLSTATE 23505 — the server action must
-- map that to a field error rather than interpolating error.message into copy.
create unique index if not exists workout_templates_user_name_key
  on public.workout_templates (user_id, lower(btrim(name)));

create index if not exists workout_templates_user_used_idx
  on public.workout_templates (user_id, last_used_on desc nulls last, created_at desc);

drop trigger if exists workout_templates_set_updated_at on public.workout_templates;
create trigger workout_templates_set_updated_at
  before update on public.workout_templates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- workout_template_exercises — the movements inside a blueprint
-- ---------------------------------------------------------------------------
create table if not exists public.workout_template_exercises (
  id                  uuid primary key default gen_random_uuid(),
  template_id         uuid not null references public.workout_templates (id) on delete cascade,
  -- Denormalised exactly like workout_exercises.user_id: the RLS policy keys on
  -- it, so a child row never depends on a join to be secure.
  user_id             uuid not null references auth.users (id) on delete cascade,
  name                text not null check (char_length(btrim(name)) between 1 and 80),
  position            integer not null default 0,
  target_sets         integer not null default 3  check (target_sets between 1 and 20),
  target_reps         integer not null default 8  check (target_reps between 0 and 100),
  -- Overrides rest_targets.target_seconds only while a session started from
  -- this template is running. Displayed as a hint; never written into a set.
  target_rest_seconds integer not null default 90 check (target_rest_seconds between 0 and 1800),
  -- Seed load for the FIRST run, before any history exists for this movement.
  -- Real history from workout_sets always wins over this value.
  target_weight_kg    numeric(6, 2) check (target_weight_kg is null
                                           or (target_weight_kg >= 0 and target_weight_kg <= 1000)),
  created_at          timestamptz not null default now()
);

create index if not exists workout_template_exercises_template_idx
  on public.workout_template_exercises (template_id, position);
create index if not exists workout_template_exercises_user_name_idx
  on public.workout_template_exercises (user_id, name);

-- ---------------------------------------------------------------------------
-- workout_sessions — one training session
-- ---------------------------------------------------------------------------
create table if not exists public.workout_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  name             text not null default 'Workout',
  performed_on     date not null default current_date,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes            text,
  -- MUST be `on delete set null`. `cascade` here — the instinctive choice, since
  -- every other FK in this file cascades — would make deleting a template delete
  -- every workout ever performed under it, and workout_exercises/workout_sets
  -- cascade from the session, so the sets would go too.
  template_id      uuid references public.workout_templates (id) on delete set null,
  created_at       timestamptz not null default now()
);

create index if not exists workout_sessions_user_date_idx
  on public.workout_sessions (user_id, performed_on desc, created_at desc);

-- workout_sessions_template_idx lives in "Columns added after 1.0" at the foot
-- of this file: on a pre-003 database the create table above is a no-op, so
-- template_id does not exist yet and indexing it here would abort the script.

-- ---------------------------------------------------------------------------
-- workout_exercises — an exercise inside a session
-- ---------------------------------------------------------------------------
create table if not exists public.workout_exercises (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  position   integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists workout_exercises_session_idx
  on public.workout_exercises (session_id, position);
create index if not exists workout_exercises_user_name_idx
  on public.workout_exercises (user_id, name);

-- ---------------------------------------------------------------------------
-- workout_sets — a single set of an exercise
-- ---------------------------------------------------------------------------
create table if not exists public.workout_sets (
  id           uuid primary key default gen_random_uuid(),
  exercise_id  uuid not null references public.workout_exercises (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  set_number   integer not null default 1,
  reps         integer not null default 0 check (reps between 0 and 1000),
  weight_kg    numeric(6, 2) not null default 0 check (weight_kg >= 0),
  rest_seconds integer not null default 0 check (rest_seconds >= 0),
  created_at   timestamptz not null default now()
);

create index if not exists workout_sets_exercise_idx
  on public.workout_sets (exercise_id, set_number);

-- ---------------------------------------------------------------------------
-- rest_targets — one saved rest default per exercise name
-- ---------------------------------------------------------------------------
create table if not exists public.rest_targets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  -- normalizeExerciseKey(name): trimmed, whitespace-collapsed, lowercased.
  -- Always recomputed server-side; never accepted from a client.
  exercise_key   text not null check (char_length(exercise_key) between 1 and 80),
  -- Display casing, last write wins. Never the join key.
  exercise_name  text not null check (char_length(btrim(exercise_name)) between 1 and 80),
  -- integer, not numeric: PostgREST returns numeric as a STRING, and a string
  -- silently concatenates inside the countdown arithmetic.
  target_seconds integer not null default 120 check (target_seconds between 15 and 600),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Required before `onConflict: 'user_id,exercise_key'` will upsert; without
  -- it supabase-js returns 42P10 instead.
  unique (user_id, exercise_key)
);

create index if not exists rest_targets_user_key_idx
  on public.rest_targets (user_id, exercise_key);

drop trigger if exists rest_targets_set_updated_at on public.rest_targets;
create trigger rest_targets_set_updated_at
  before update on public.rest_targets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- meals — nutrition log
-- ---------------------------------------------------------------------------
create table if not exists public.meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  type       meal_type not null default 'snack',
  calories   numeric(7, 1) not null default 0 check (calories >= 0),
  protein_g  numeric(6, 1) not null default 0 check (protein_g >= 0),
  carbs_g    numeric(6, 1) not null default 0 check (carbs_g >= 0),
  fats_g     numeric(6, 1) not null default 0 check (fats_g >= 0),
  -- Grams logged, when known. NULLABLE on purpose: NULL means the user did not
  -- record a weight (manual macro entry, a coach suggestion, or a pre-003 row).
  -- A DEFAULT 0 would be a lie and would make an unweighed meal
  -- indistinguishable from a weighed one. Named constraint so the guarded
  -- `add constraint` at the foot of this file is a no-op on a fresh install.
  quantity_g numeric(7, 1) constraint meals_quantity_g_range
             check (quantity_g is null or (quantity_g > 0 and quantity_g <= 5000)),
  logged_on  date not null default current_date,
  created_at timestamptz not null default now()
);

-- No index on quantity_g: it is never filtered or ordered on.
create index if not exists meals_user_date_idx
  on public.meals (user_id, logged_on desc);

-- ---------------------------------------------------------------------------
-- meal_templates — a saved meal, or a whole saved day
-- ---------------------------------------------------------------------------
create table if not exists public.meal_templates (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  kind         meal_template_kind not null default 'meal',
  note         text check (note is null or char_length(note) <= 300),
  -- Set when captured from a logged day. Display only.
  source_date  date,
  use_count    integer not null default 0 check (use_count >= 0),
  last_used_on date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Deliberately NO unique index on (user_id, name): duplicate names are the
-- user's business, and a unique constraint would make repeatedly saving
-- "today as a template" fail with a raw Postgres error.
create index if not exists meal_templates_user_idx
  on public.meal_templates (user_id, kind, created_at desc);

drop trigger if exists meal_templates_set_updated_at on public.meal_templates;
create trigger meal_templates_set_updated_at
  before update on public.meal_templates
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- meal_template_items — the meals inside a diet template
-- ---------------------------------------------------------------------------
create table if not exists public.meal_template_items (
  id          uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.meal_templates (id) on delete cascade,
  -- Carried on the child row too, like workout_exercises/workout_sets, so the
  -- RLS policy is a plain auth.uid() = user_id with no join.
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  type        meal_type not null default 'snack',
  -- Precision mirrors public.meals exactly, including quantity_g, so applying a
  -- template is a straight column copy.
  calories    numeric(7, 1) not null default 0 check (calories  >= 0),
  protein_g   numeric(6, 1) not null default 0 check (protein_g >= 0),
  carbs_g     numeric(6, 1) not null default 0 check (carbs_g   >= 0),
  fats_g      numeric(6, 1) not null default 0 check (fats_g    >= 0),
  quantity_g  numeric(7, 1) check (quantity_g is null
                                   or (quantity_g > 0 and quantity_g <= 5000)),
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists meal_template_items_template_idx
  on public.meal_template_items (template_id, position);

-- Cardinality rules (kind='meal' => exactly one item and one slot; max 20
-- items) are enforced in the server actions, not by a trigger: this codebase
-- has no validation triggers and the actions are the only write path.

-- ---------------------------------------------------------------------------
-- goal_history — a snapshot every time the goal or the stats change
-- ---------------------------------------------------------------------------
create table if not exists public.goal_history (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users (id) on delete cascade,
  goal            goal_type not null,
  bmr             numeric(7, 1) not null,
  tdee            numeric(7, 1) not null,
  target_calories numeric(7, 1) not null,
  protein_g       numeric(6, 1) not null,
  carbs_g         numeric(6, 1) not null,
  fats_g          numeric(6, 1) not null,
  weight_kg       numeric(5, 1) not null,
  created_at      timestamptz not null default now()
);

create index if not exists goal_history_user_idx
  on public.goal_history (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- ai_reviews — one stored coaching review per generation
-- Stored rather than regenerated because the free Gemini tier is a few hundred
-- calls a day: the dashboard renders the latest row from one indexed read and
-- never calls the model during a page render.
-- ---------------------------------------------------------------------------
create table if not exists public.ai_reviews (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  status        ai_review_status not null default 'ready',
  -- The goal in force when this was generated. A goal switch invalidates the
  -- advice, so this is what makes "stale" detectable without an API call.
  goal          goal_type not null,
  period_start  date not null,
  period_end    date not null,
  -- 'auto' = fired once by the dashboard card when stale; 'manual' = the
  -- button. Named trigger_kind because TRIGGER is a SQL keyword.
  trigger_kind  text not null default 'manual' check (trigger_kind in ('manual', 'auto')),
  model         text,
  -- FNV-1a hex of the rounded metric object that was sent. An identical digest
  -- plus a fresh row means nothing has changed, so a refresh is free.
  input_digest  text not null,
  -- Validated AiReviewContent. jsonb because the action list is variable
  -- length; narrowed by parseReviewContent() before it is ever rendered.
  content       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now()
);

create index if not exists ai_reviews_user_created_idx
  on public.ai_reviews (user_id, created_at desc);

-- ===========================================================================
-- Row Level Security
-- ===========================================================================
alter table public.profiles                   enable row level security;
alter table public.weight_logs                enable row level security;
alter table public.workout_templates          enable row level security;
alter table public.workout_template_exercises enable row level security;
alter table public.workout_sessions           enable row level security;
alter table public.workout_exercises          enable row level security;
alter table public.workout_sets               enable row level security;
alter table public.rest_targets               enable row level security;
alter table public.meals                      enable row level security;
alter table public.meal_templates             enable row level security;
alter table public.meal_template_items        enable row level security;
alter table public.goal_history               enable row level security;
alter table public.ai_reviews                 enable row level security;

-- profiles: the row's primary key *is* the user id
drop policy if exists "profiles are self-service" on public.profiles;
create policy "profiles are self-service" on public.profiles
  for all to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- every other table: scoped by user_id
drop policy if exists "own weight logs" on public.weight_logs;
create policy "own weight logs" on public.weight_logs
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own templates" on public.workout_templates;
create policy "own templates" on public.workout_templates
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own template exercises" on public.workout_template_exercises;
create policy "own template exercises" on public.workout_template_exercises
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Policies are row-level, not column-level, so workout_sessions.template_id and
-- meals.quantity_g are covered by the policies below the moment they exist. Do
-- NOT add a second policy for a new column: multiple permissive policies on the
-- same table/command are OR-ed, so an extra one can only widen access.
drop policy if exists "own sessions" on public.workout_sessions;
create policy "own sessions" on public.workout_sessions
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own exercises" on public.workout_exercises;
create policy "own exercises" on public.workout_exercises
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own sets" on public.workout_sets;
create policy "own sets" on public.workout_sets
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own rest targets" on public.rest_targets;
create policy "own rest targets" on public.rest_targets
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own meals" on public.meals;
create policy "own meals" on public.meals
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own meal templates" on public.meal_templates;
create policy "own meal templates" on public.meal_templates
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own meal template items" on public.meal_template_items;
create policy "own meal template items" on public.meal_template_items
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own goal history" on public.goal_history;
create policy "own goal history" on public.goal_history
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ai_reviews: SELECT and INSERT only, and that is deliberate.
-- The count of rows in a rolling window IS the free-tier rate limit. If a
-- client could DELETE rows it could reset its own quota, and if it could UPDATE
-- them it could rewrite stored advice. Do NOT "tidy" these into `for all` to
-- match the other tables — the omission is load-bearing.
drop policy if exists "own reviews are readable" on public.ai_reviews;
create policy "own reviews are readable" on public.ai_reviews
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "own reviews are insertable" on public.ai_reviews;
create policy "own reviews are insertable" on public.ai_reviews
  for insert to authenticated
  with check (auth.uid() = user_id);

-- ===========================================================================
-- Auto-provision a profile row the moment a user signs up.
-- SECURITY DEFINER so it can insert past RLS during the auth transaction.
-- ===========================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===========================================================================
-- Usage counter for workout templates
-- SECURITY INVOKER, deliberately not definer: this touches per-user rows, so
-- the UPDATE must stay filtered by the "own templates" policy — a forged
-- template id then updates zero rows instead of someone else's counter.
-- ===========================================================================
create or replace function public.bump_template_usage(
  p_template_id uuid,
  p_used_on     date
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  update public.workout_templates
     set use_count    = use_count + 1,
         last_used_on = case
                          when p_used_on is null then last_used_on
                          else greatest(coalesce(last_used_on, p_used_on), p_used_on)
                        end
   where id = p_template_id;
end;
$$;

revoke all on function public.bump_template_usage(uuid, date) from public;
grant execute on function public.bump_template_usage(uuid, date) to authenticated;

-- ===========================================================================
-- Columns added after 1.0
-- ---------------------------------------------------------------------------
-- The blocks above are `create table if not exists`, so on a database created
-- by an earlier version of this file they are no-ops and the columns declared
-- inside them never land. These statements are what carry the new columns onto
-- such a database; on a fresh install every one of them is a no-op.
-- Mirrors supabase/migrations/003_templates_and_review.sql.
-- ===========================================================================
alter table public.meals
  add column if not exists quantity_g numeric(7, 1);

-- `add column if not exists` does NOT re-add an inline CHECK when the column is
-- already there, so the constraint gets its own guarded block — the same idiom
-- the enums use, and the reason the inline declaration above names it.
do $$ begin
  alter table public.meals
    add constraint meals_quantity_g_range
    check (quantity_g is null or (quantity_g > 0 and quantity_g <= 5000));
exception when duplicate_object then null; end $$;

comment on column public.meals.quantity_g is
  'Grams logged, when known. NULL = quantity not recorded. Macros are stored absolutely and are NOT derived from this column at read time.';

alter table public.workout_sessions
  add column if not exists template_id uuid
  references public.workout_templates (id) on delete set null;

create index if not exists workout_sessions_template_idx
  on public.workout_sessions (template_id, performed_on desc);
