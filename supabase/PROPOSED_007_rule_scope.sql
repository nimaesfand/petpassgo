-- PROPOSED, NOT APPLIED. Lets a rule say, as facts a person reviewed, where it applies and what it answers. Additive: every new column is
-- empty, and an empty one means "unknown", which holds the trip. No existing rule, right or reader changes.
--   outcome              required | not_required | unknown
--   areas                where the flight lands: US-48, one state (US-NY), US-HI, CA, MX ...
--   except_areas         landing places the rule does not cover
--   from_areas           where the flight may start
--   except_from_areas    starting places it does not cover (today: states with a screwworm zone)
--   mode                 cabin | hold
--   reviewed_on, reviewed_by, source_version   who read the source page, when, and which version of it
-- A rule can only carry an answer together with its places, the day it was really read, by whom, and the version of the page.
-- Changing the words or the source of a reviewed rule clears its answer, so an old review never vouches for new text.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'airline_requirements' and column_name in ('outcome', 'areas', 'reviewed_on')) then raise exception 'STOP: PROPOSED_007 is already applied, or someone added these columns'; end if;
end $$;

create function public.rule_areas_ok(a text[]) returns boolean language sql immutable set search_path = '' as $$
  select a is null or (cardinality(a) > 0 and array_ndims(a) = 1 and array_position(a, null) is null and not exists (select 1 from unnest(a) x where x !~ '^[A-Z]{2}(-[A-Z0-9]{2})?$'))
$$;

alter table public.airline_requirements
  add column outcome text, add column areas text[], add column except_areas text[], add column from_areas text[], add column except_from_areas text[],
  add column mode text, add column reviewed_on date, add column reviewed_by text, add column source_version text,
  add constraint rule_outcome_ok check (outcome in ('required', 'not_required', 'unknown')),
  add constraint rule_mode_ok check (mode in ('cabin', 'hold')),
  add constraint rule_areas_ok check (public.rule_areas_ok(areas) and public.rule_areas_ok(except_areas) and public.rule_areas_ok(from_areas) and public.rule_areas_ok(except_from_areas)),
  add constraint rule_answer_is_reviewed check (outcome is null or outcome = 'unknown' or (areas is not null and reviewed_on is not null and coalesce(length(btrim(reviewed_by)), 0) > 0 and coalesce(length(btrim(source_version)), 0) > 0 and coalesce(source_url, '') ~ '^https://'));

create function public.rule_review_follows_text() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.title, new.description, new.source_url, new.status, new.destination_match, new.airline, new.animal_type, new.role, new.trip_type, new.category)
     is distinct from (old.title, old.description, old.source_url, old.status, old.destination_match, old.airline, old.animal_type, old.role, old.trip_type, old.category)
     and new.reviewed_on is not distinct from old.reviewed_on and new.source_version is not distinct from old.source_version then
    new.outcome := null; new.reviewed_on := null; new.reviewed_by := null; new.source_version := null;
  end if;
  return new;
end $$;
create trigger rule_review_follows_text before update on public.airline_requirements for each row execute function public.rule_review_follows_text();
revoke all on function public.rule_review_follows_text() from public, anon, authenticated;
commit;
