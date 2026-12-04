-- Stage 1 (Money), approved by Nima Dec 4, 2026 (D15).
-- 1) renewal_consents: proof of California auto-renewal consent (Cal. Bus. & Prof. Code 17602(a)(6)).
--    Kept 3 years, or 1 year after membership ends, whichever is longer. Server access only.
--    Insert-only: no updates or deletes, and no link to auth.users, so account deletion never removes it.
create table if not exists public.renewal_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  guest_checkout_id uuid,
  email text,
  plan text not null,
  terms_version text not null,
  terms_text text not null,
  consented_at timestamptz not null default now(),
  ip text,
  user_agent text,
  stripe_checkout_session_id text,
  created_at timestamptz not null default now()
);
create index if not exists renewal_consents_user_idx on public.renewal_consents (user_id);
create index if not exists renewal_consents_session_idx on public.renewal_consents (stripe_checkout_session_id);
alter table public.renewal_consents enable row level security;
revoke all on public.renewal_consents from anon, authenticated;
grant select, insert on public.renewal_consents to service_role;

create or replace function public.renewal_consents_insert_only()
returns trigger language plpgsql set search_path to 'public' as $$
begin
  raise exception 'renewal_consents is insert-only';
end $$;
drop trigger if exists renewal_consents_no_change on public.renewal_consents;
create trigger renewal_consents_no_change before update or delete on public.renewal_consents
  for each row execute function public.renewal_consents_insert_only();

-- 2) Trips: refund state and when Travel Pass-specific preparation started (set once, never cleared).
alter table public.trips add column if not exists pass_prep_started_at timestamptz;
alter table public.trips add column if not exists refunded_at timestamptz;
alter table public.trips add column if not exists refund_reason text;

-- Customers can't set or clear these themselves (same guard as paid/paid_at).
create or replace function public.trips_guard_paid()
 returns trigger
 language plpgsql
 set search_path to 'public'
as $function$
begin
  if current_user in ('anon','authenticated') then
    if tg_op = 'INSERT' then
      new.paid := false; new.paid_at := null; new.stripe_checkout_session_id := null; new.details_first_viewed_at := null; new.free_trip := false;
      new.pass_prep_started_at := null; new.refunded_at := null; new.refund_reason := null;
    else
      new.paid := old.paid; new.paid_at := old.paid_at; new.stripe_checkout_session_id := old.stripe_checkout_session_id;
      new.details_first_viewed_at := old.details_first_viewed_at; new.free_trip := old.free_trip;
      new.pass_prep_started_at := old.pass_prep_started_at; new.refunded_at := old.refunded_at; new.refund_reason := old.refund_reason;
      -- A free easy-trip pass stays on the trip it was checked for.
      if old.free_trip then
        new.origin := old.origin; new.destination := old.destination; new.airline := old.airline;
        new.role := old.role; new.animal_type := old.animal_type; new.service_kind := old.service_kind;
        new.connecting := old.connecting; new.second_airline := old.second_airline; new.pet_travel := old.pet_travel;
        new.segments := old.segments; new.pet_count := old.pet_count;
      end if;
    end if;
  end if;
  return new;
end $function$;

-- 3) Marking a step done on a paid Travel Pass trip starts its preparation, once.
--    The DOT Service Animal and Relief forms never count (A18, D2; test 12a). Undo never clears it.
create or replace function public.trip_step_marks_prep()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.completed is true then
    update public.trips t set pass_prep_started_at = now()
     where t.id = new.trip_id and t.paid and not coalesce(t.free_trip, false)
       and t.pass_prep_started_at is null
       and not exists (select 1 from public.airline_requirements r
                        where r.id = new.requirement_id and r.title ~* '^DOT ');
  end if;
  return new;
end $$;
revoke all on function public.trip_step_marks_prep() from public, anon, authenticated;
drop trigger if exists trip_step_marks_prep on public.trip_requirement_status;
create trigger trip_step_marks_prep after insert or update of completed on public.trip_requirement_status
  for each row execute function public.trip_step_marks_prep();
