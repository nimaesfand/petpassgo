-- PROPOSED, NOT APPLIED. Run after PROPOSED_003, because 003 compares the pets table with the one that was inspected.
-- One new, empty column: a birthday that is only partly known, "2021" or "2021-04". A full date stays in date_of_birth, and no existing
-- birthday is changed. The table's own rights and owner rules cover the column. Without it the app still works: a partly known birthday is
-- then left out, never filled in with a made-up day. Undo: PROPOSED_008_birthday_known_ROLLBACK.sql
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
alter table public.pets add column birth_known text constraint pets_birth_known_ok check (birth_known ~ '^(19|20)[0-9]{2}(-(0[1-9]|1[0-2]))?$');
commit;
