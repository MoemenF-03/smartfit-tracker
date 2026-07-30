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
-- workout_sessions — one training session
-- ---------------------------------------------------------------------------
create table if not exists public.workout_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  name             text not null default 'Workout',
  performed_on     date not null default current_date,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  notes            text,
  created_at       timestamptz not null default now()
);

create index if not exists workout_sessions_user_date_idx
  on public.workout_sessions (user_id, performed_on desc, created_at desc);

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
  logged_on  date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists meals_user_date_idx
  on public.meals (user_id, logged_on desc);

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

-- ===========================================================================
-- Row Level Security
-- ===========================================================================
alter table public.profiles          enable row level security;
alter table public.weight_logs       enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets      enable row level security;
alter table public.meals             enable row level security;
alter table public.goal_history      enable row level security;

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

drop policy if exists "own meals" on public.meals;
create policy "own meals" on public.meals
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own goal history" on public.goal_history;
create policy "own goal history" on public.goal_history
  for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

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
