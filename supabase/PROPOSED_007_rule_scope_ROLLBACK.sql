-- PROPOSED, NOT APPLIED. Undoes PROPOSED_007. The site keeps working: without these columns every trip that needs them is held.
-- It removes the recorded reviews, so copy them first.
begin;
set local lock_timeout = '3s';
drop trigger rule_review_follows_text on public.airline_requirements;
drop function public.rule_review_follows_text();
alter table public.airline_requirements
  drop constraint rule_outcome_ok, drop constraint rule_mode_ok, drop constraint rule_areas_ok, drop constraint rule_answer_is_reviewed,
  drop column outcome, drop column areas, drop column except_areas, drop column from_areas, drop column except_from_areas, drop column mode, drop column reviewed_on, drop column reviewed_by, drop column source_version;
drop function public.rule_areas_ok(text[]);
commit;
