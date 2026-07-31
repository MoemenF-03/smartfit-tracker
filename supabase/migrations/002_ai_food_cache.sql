-- ===========================================================================
-- SmartFit Tracker — AI food estimate cache
-- ---------------------------------------------------------------------------
-- Run this in the Supabase SQL Editor AFTER schema.sql.
-- Safe to run more than once.
--
-- Why this table exists: the free Gemini tier is capped at a few hundred to a
-- few thousand requests a day. Food macros are a pure function of the food, so
-- one lookup can serve every user forever. Values are stored PER 100 g and
-- scaled at read time, which means "chicken breast" is a single cache entry no
-- matter what quantity anyone asks for.
--
-- Privacy: this table holds food names and macro numbers only. There is no
-- user_id column and no personal data of any kind — that is deliberate, and it
-- is what makes the cache safe to share across all users.
-- ===========================================================================

create table if not exists public.food_estimates (
  -- Normalised lookup key: lowercased, whitespace-collapsed food name.
  query        text primary key,
  -- What the model understood the food to be, for display back to the user.
  label        text not null,
  -- All values per 100 g.
  calories     numeric(7, 2) not null check (calories  >= 0 and calories  <= 2000),
  protein_g    numeric(6, 2) not null check (protein_g >= 0 and protein_g <= 100),
  carbs_g      numeric(6, 2) not null check (carbs_g   >= 0 and carbs_g   <= 100),
  fats_g       numeric(6, 2) not null check (fats_g    >= 0 and fats_g    <= 100),
  -- 0..1 — how sure the model was. Low values are surfaced as a warning.
  confidence   numeric(3, 2) not null default 0.5 check (confidence between 0 and 1),
  hit_count    integer not null default 0,
  created_at   timestamptz not null default now()
);

alter table public.food_estimates enable row level security;

-- Readable by any signed-in user: the contents are reference data, not personal
-- data, and a shared cache is the whole point.
drop policy if exists "food estimates are readable" on public.food_estimates;
create policy "food estimates are readable" on public.food_estimates
  for select to authenticated
  using (true);

-- Writes go through a SECURITY DEFINER function below rather than a direct
-- insert policy, so a client cannot poison the shared cache with arbitrary rows.
drop policy if exists "food estimates are insertable" on public.food_estimates;

-- ---------------------------------------------------------------------------
-- Upsert helper. SECURITY DEFINER so the server action can write while clients
-- still have no direct INSERT/UPDATE path to the table.
-- ---------------------------------------------------------------------------
create or replace function public.cache_food_estimate(
  p_query      text,
  p_label      text,
  p_calories   numeric,
  p_protein_g  numeric,
  p_carbs_g    numeric,
  p_fats_g     numeric,
  p_confidence numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Reject obviously bad payloads rather than caching them for everyone.
  if p_query is null or length(trim(p_query)) = 0 then return; end if;
  if p_calories < 0 or p_calories > 2000 then return; end if;
  if p_protein_g < 0 or p_protein_g > 100 then return; end if;
  if p_carbs_g   < 0 or p_carbs_g   > 100 then return; end if;
  if p_fats_g    < 0 or p_fats_g    > 100 then return; end if;

  insert into public.food_estimates
    (query, label, calories, protein_g, carbs_g, fats_g, confidence)
  values
    (p_query, p_label, p_calories, p_protein_g, p_carbs_g, p_fats_g,
     coalesce(p_confidence, 0.5))
  on conflict (query) do update
    set label      = excluded.label,
        calories   = excluded.calories,
        protein_g  = excluded.protein_g,
        carbs_g    = excluded.carbs_g,
        fats_g     = excluded.fats_g,
        confidence = excluded.confidence;
end;
$$;

revoke all on function public.cache_food_estimate(text, text, numeric, numeric, numeric, numeric, numeric) from public;
grant execute on function public.cache_food_estimate(text, text, numeric, numeric, numeric, numeric, numeric) to authenticated;

-- Bump the hit counter so it's possible to see which foods are worth curating.
create or replace function public.bump_food_estimate(p_query text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.food_estimates
     set hit_count = hit_count + 1
   where query = p_query;
end;
$$;

revoke all on function public.bump_food_estimate(text) from public;
grant execute on function public.bump_food_estimate(text) to authenticated;
