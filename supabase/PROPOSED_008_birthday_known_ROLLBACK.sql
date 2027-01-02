-- PROPOSED, NOT APPLIED. Undoes PROPOSED_008. It refuses while a pet has such a birthday: that is something its owner told us.
begin;
set local lock_timeout = '3s';
lock table public.pets in share row exclusive mode;
do $$ begin if exists (select 1 from public.pets where birth_known is not null) then raise exception 'STOP: pets have a partly known birthday'; end if; end $$;
alter table public.pets drop column birth_known;
commit;
