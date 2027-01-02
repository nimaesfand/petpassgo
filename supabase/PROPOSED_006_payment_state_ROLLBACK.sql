-- PROPOSED, NOT APPLIED. Undoes PROPOSED_006. Only after the site is back on a version that doesn't use it (a394b40 or earlier).
-- It refuses while anything is still owed: an open payment page, an unfinished task or an open case. Those records are never thrown away
-- by an undo. To go back sooner, publish the earlier version and LEAVE these tables in place: that version ignores them. That is the
-- ordinary way back. This file is only for removing the tables for good.
begin;
set local lock_timeout = '3s';
lock table public.purchase_attempts, public.payment_tasks, public.payment_cases in share row exclusive mode;
do $$
begin
  if exists (select 1 from public.purchase_attempts where state = 'open') or exists (select 1 from public.payment_tasks where state = 'open') or exists (select 1 from public.payment_cases where state = 'open' or notified_at is null)
  then raise exception 'STOP: something is still open. Leave the tables in place'; end if;
  if exists (select 1 from public.guest_checkouts where claimed_user_id is not null and claimed_at is not null and finished_at is null and progress is not null) or exists (select 1 from public.passport_drafts where claimed_by is not null and finished_at is null and progress is not null)
  then raise exception 'STOP: a purchase or a passport is still being finished'; end if;
  if exists (select 1 from public.memberships where granted_until > now()) then raise exception 'STOP: a membership still has time given by the team'; end if;
end $$;
drop function public.take_payment_tasks(text, integer, integer);
drop function public.reserve_purchase(uuid, text, text, uuid, text, jsonb, jsonb, text, text);
drop table public.payment_cursors, public.payment_cases, public.payment_tasks, public.purchase_attempts;
alter table public.memberships drop column granted_until;
alter table public.passport_drafts drop column finished_at, drop column progress;
alter table public.guest_checkouts drop column finished_at, drop column progress;
commit;
