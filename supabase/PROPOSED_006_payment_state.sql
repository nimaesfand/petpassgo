-- PROPOSED, NOT APPLIED. Revised January 1, 2027, evening. Durable state for payments. Additive: no existing row, column, right or rule is
-- changed or removed, and the live app (a394b40) keeps working with it. The payment candidate needs it first. Undo: PROPOSED_006_payment_state_ROLLBACK.sql.
--   purchase_attempts   one open payment page per person, so two tabs or two requests can't both be paid
--   payment_tasks       what we still owe a payment: written down before the work starts, closed only when the work is really done
--   payment_cases       what a person has to look at, kept until someone closes it, and whether the email about it really went out
--   payment_cursors     how far the catch-up with Stripe got, so a stopped run goes on from there
-- Older purchases and passports are NOT marked as finished here. A date, a purchase row or a pet doesn't prove that everything arrived, so
-- the app looks at each one and decides from what is there (lib/guestCheckout.js, lib/passportClaim.js).
-- Server only. No customer names, emails or pets in tasks or cases: references only. An attempt keeps the email and the order it is for.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $$
begin
  if to_regclass('public.purchase_attempts') is not null or to_regclass('public.payment_tasks') is not null then raise exception 'STOP: PROPOSED_006 is already applied'; end if;
  if (select md5(string_agg(c.relname || '.' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull, ',' order by c.relname, a.attnum))
      from pg_attribute a join pg_class c on c.oid = a.attrelid
      where c.relnamespace = 'public'::regnamespace and a.attnum > 0 and not a.attisdropped and c.relkind = 'r'
        and c.relname in ('memberships','stripe_customers','stripe_events','purchases','guest_checkouts','guest_refunds','purchase_emails','passport_drafts')) <> '35157ec27fd472eeafcc1396fa2bf28a'
  then raise exception 'STOP: a payment table differs from the one inspected on January 1, 2027'; end if;
end $$;

create table public.purchase_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text not null check (email = lower(btrim(email)) and email <> ''),
  plan text not null check (plan in ('membership', 'join', 'member_pass')),
  trip_id uuid,                       -- no link on purpose: a trip that goes away must not take the payment's record with it
  itinerary text,                     -- fingerprint of the trip that was checked before the page was made
  params jsonb not null,              -- the exact request to Stripe, so asking twice gives the same page
  payload jsonb,                      -- a guest's own order (trip, where they came from, tips yes or no), tied to this payment for good
  policy_version text not null,
  policy_text text not null,          -- the refund, renewal and cancellation wording this purchase was offered under, word for word
  checked_at timestamptz,             -- the last look at whether this may be sold was finished, and the answer was yes
  state text not null default 'open' check (state in ('open', 'paid', 'closed')),
  stripe_checkout_session_id text unique,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check ((state = 'open') = (ended_at is null)),
  check (stripe_checkout_session_id is null or checked_at is not null)  -- no payment page for something that wasn't checked
);
create unique index purchase_attempts_one_open_email on public.purchase_attempts (email) where state = 'open';
create unique index purchase_attempts_one_open_user on public.purchase_attempts (user_id) where state = 'open' and user_id is not null;

create table public.payment_tasks (
  id text primary key,                -- 'event:evt_...', 'session:cs_...', 'claim:<guest purchase>', 'passport:<saved passport>', 'refund:re_...'
  kind text not null,
  ref text not null,
  data jsonb not null default '{}'::jsonb,
  state text not null default 'open' check (state in ('open', 'done')),
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  lease_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  done_at timestamptz,
  check ((state = 'done') = (done_at is not null))
);
create index payment_tasks_due on public.payment_tasks (next_at, id) where state = 'open';

create table public.payment_cases (
  id text primary key,                -- '<kind>:<reference>', so the same problem is one case
  kind text not null,
  ref text not null,
  lines jsonb not null default '[]'::jsonb,
  needs_person boolean not null default true,
  state text not null default 'open' check (state in ('open', 'closed')),
  created_at timestamptz not null default now(),
  notified_at timestamptz,            -- set only when the email service accepted the message
  notify_tries integer not null default 0,
  next_notify_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_note text
);
create index payment_cases_open on public.payment_cases (created_at) where state = 'open';
create index payment_cases_unsent on public.payment_cases (next_notify_at, id) where notified_at is null;

create table public.payment_cursors (name text primary key, value jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());

alter table public.guest_checkouts add column finished_at timestamptz;   -- settled: the access was looked at and is there, or nothing is owed, or a person has it
alter table public.guest_checkouts add column progress jsonb;            -- what this claim has added so far. null on a claimed one = an earlier version did it
alter table public.passport_drafts add column finished_at timestamptz;   -- settled, in the same sense
alter table public.passport_drafts add column progress jsonb;
alter table public.memberships add column granted_until timestamptz;     -- time given by the team, apart from what was paid

-- One person, one open page. Returns the open attempt if there is one (new = false), or makes this one.
create function public.reserve_purchase(p_user uuid, p_email text, p_plan text, p_trip uuid, p_itinerary text, p_params jsonb, p_payload jsonb, p_policy text, p_policy_text text) returns jsonb
language plpgsql set search_path = public as $$
declare e text := lower(btrim(p_email)); a public.purchase_attempts;
begin
  if coalesce(e, '') = '' then raise exception 'email needed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('purchase:' || e, 6));
  if p_user is not null then perform pg_advisory_xact_lock(hashtextextended('purchase:' || p_user::text, 6)); end if;
  select * into a from public.purchase_attempts where state = 'open' and (email = e or (p_user is not null and user_id = p_user)) order by created_at limit 1;
  if found then
    return jsonb_build_object('new', false, 'same', a.plan = p_plan and a.email = e and a.user_id is not distinct from p_user and a.trip_id is not distinct from p_trip and a.itinerary is not distinct from p_itinerary and a.policy_version = p_policy, 'attempt', to_jsonb(a));
  end if;
  insert into public.purchase_attempts (user_id, email, plan, trip_id, itinerary, params, payload, policy_version, policy_text) values (p_user, e, p_plan, p_trip, p_itinerary, p_params, p_payload, p_policy, p_policy_text) returning * into a;
  return jsonb_build_object('new', true, 'same', true, 'attempt', to_jsonb(a));
end $$;

-- Hands out work that is due, to one worker at a time. A worker that stops halfway loses its turn when the lease ends.
create function public.take_payment_tasks(p_id text, p_limit integer, p_seconds integer) returns setof public.payment_tasks
language sql set search_path = public as $$
  update public.payment_tasks t set attempts = t.attempts + 1, lease_until = now() + make_interval(secs => p_seconds)
  where t.id in (select id from public.payment_tasks where state = 'open' and (lease_until is null or lease_until < now()) and (id = p_id or (p_id is null and next_at <= now())) order by next_at, id limit p_limit for update skip locked)
  returning t.*
$$;

alter table public.purchase_attempts enable row level security;
alter table public.payment_tasks enable row level security;
alter table public.payment_cases enable row level security;
alter table public.payment_cursors enable row level security;
revoke all on public.purchase_attempts, public.payment_tasks, public.payment_cases, public.payment_cursors from public, anon, authenticated, service_role; -- the server adds and closes, it never throws away
grant select, insert, update on public.payment_tasks, public.payment_cases, public.payment_cursors to service_role;
-- What was ordered, asked of Stripe and promised can't be changed afterwards, not even by the server. Only how it went on can.
grant select, insert on public.purchase_attempts to service_role;
grant update (state, ended_at, checked_at, stripe_checkout_session_id) on public.purchase_attempts to service_role;
revoke all on function public.reserve_purchase(uuid, text, text, uuid, text, jsonb, jsonb, text, text) from public, anon, authenticated;
revoke all on function public.take_payment_tasks(text, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_purchase(uuid, text, text, uuid, text, jsonb, jsonb, text, text) to service_role;
grant execute on function public.take_payment_tasks(text, integer, integer) to service_role;
commit;
