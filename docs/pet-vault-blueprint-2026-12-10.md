PET VAULT IMPLEMENTATION BLUEPRINT, REVISED v2 (from Sisqo, Dec 10, 2026, 5:30 PM PT)
Status: plan and documentation only, for Nima's review. Planning approval is not authorization to implement. No code, SQL, Stripe, website, config or deploy change was made. Each stage needs Nima's explicit approval before any work starts.
Approved direction (Nima, pt626u and pt628u): four tabs Home, Pets, Trips, Account on desktop and phone; each pet's information inside Pets; a simpler Home; Account with Membership first; functionality and payment kept separate from visual work; the Phase 1 stages (Stage 0–7 order) before the visual phase. Screenshots and mockups are unchanged except MK-PET-HEALTH and MK-PET-ABOUT (both devices).

WHAT CHANGED IN v2 (the 7 corrections from pt628u)
1. SQL-1 checked against the real queries. PASS: both client reads name only columns inside the grant; no select('*'); the client never writes. SQL-1 is unchanged, and now comes with a rollback and a read-only verification procedure (section 4).
2. Membership matrix: the +firstrun evidence is relabelled 'never-member proxy'. It is not Ended evidence. Ended stays unverified until a test account reaches Ended through Stripe test mode on the preview (section 5). All tests kept.
3. QR tag PDF: reconfirmed missing 'Digital pet ID. Not a government ID.' (fresh download, 4:57 PM PT, pdftotext 0 matches). Added C6 (Stage 6, required) with a pdftotext acceptance test. The QR PDF status moves from verified to partially working.
4. Health: 'Scan a vet record' and 'Send to my vet' keep a place in Pets › Health & Records (MK-PET-HEALTH updated). Neither has ever completed end to end. E6 and C7 make sure neither is presented as working until its test passes. Connect My Vet stays off and separate.
5. About mockup (PDF pages 110–111): 'Trips flown' now says no completed trips, and the Dec 20 trip is labelled Upcoming. Only those 2 pages changed in the v2 PDF.
6. Stage mapping checked against f16b322 (section 11). A8 split into A8–A12, plus A13 (test 48), A14 (test 38a) and A15 (test 32). Copy work moved to C8 (Stage 6). Unspecced items moved to Phase U. The first handoff for Stage 3 contains Phase A only.
7. Phase F accessibility: F7 carries the Nov 30 audit findings, plus a no-horizontal-overflow check at 390 px. No new audit.

RULES
- Pet Vault only. No homepage or landing-page changes.
- Spec as approved Dec 2: f16b322, docs/phase-1-joint-spec-2026-12-01.txt. Keep D1–D21, A1–A26, B3–B12 and the Stage 0–7 order. No new requirements; proposed new lettered tests need Nima's numbering.
- D15: every SQL statement, grant and migration is shown to Nima and approved before it runs.
- Wallet and Connect My Vet are not working features. Vets near arrival is deferred and stays hidden.
- Copy (B10): no 'free' except 'Free Trip Assessment'; trip buttons say 'Check your trip'; no 'coming soon'; never 'official', 'certified', 'registered' or 'approved'.
- Keep every existing acceptance test. Never swap in page-load checks.
- Test accounts 6dpq5mtb+<tag>@mail.grokbot.com only. No DB writes to fake states.

1. PRODUCTION BASELINE
Not confirmed by Vercel: listDeployments for project prj_ewtZSI3HerUWeDDBJYtg9IMgQaKM in team team_mLkPdSuoogLKvzNkdy6oWx8u still returns 403 for scope nimaesfand-5208. GitHub commit statuses: main 6cf7509 and every later docs commit say 'Canceled by Ignored Build Step'. The last commit with 'Deployment has completed' is 56de806cdb5d53b83e5d09f09bda9f1b4ea4b6ce (Dec 4, 2:18 AM PT). The homepage's age header (about 6.5 days) fits that time. So production is most likely 56de806, the same code as main, since everything after it is docs only. This is inferred, not confirmed: the live findings aren't tied to a confirmed deployed commit.
Repo: main 6cf7509 (docs only since 56de806). stage1-money 7b515df is not merged (open FAIL 12a, D15 flag). PR #70 (711579b) is stale.

2. STATUS TABLE (labels)
Counts: verified working end-to-end 4; partially working 10; screen/page verified, action not tested 13; broken 2; not built or disabled 4
- [verified working end-to-end] Passport maker for a new customer, the 'passport is ready' email and the keep link. Run as 6dpq5mtb+vault1210@. Email arrived within a minute. Stopped at the keep page before checkout. Screens: D-OUT-02, M-OUT-02
- [partially working] QR tag PDF download. 1-page Letter PDF, 21 round tags in 3 sizes; all 21 QR codes decode to petpassgo.com/id/testy-847a24. Missing the D4 notice 'Digital pet ID. Not a government ID.', which the HTML tag sheet shows (components/pets/TagSheet.js:73). Rechecked Dec 10, 4:57 PM PT with a fresh download as the test account: pdftotext finds 0 matches, and lib/tagPdf.js draws no such line. Screens: D-PETS-11, M-PETS-11, e2e/qr-page-1.png
- [verified working end-to-end] Documents: upload, view, delete. Uploaded a test PDF and saved it as 'Other'. View opened a signed link with byte-identical bytes. In-page delete confirm. Row and storage object gone afterwards. Screens: D-PETS-04, M-PETS-04, D-PETS-E2E-14
- [verified working end-to-end] Add a second pet, edit it, remove it. Added 'QA Cat' as a member through the passport maker. Weight 9 lb and colour saved and survived a reload. Removed with an in-page 'can't be undone' confirm. Account back to 1 pet. Screens: D-PETS-E2E-11, D-PETS-E2E-12, D-PETS-E2E-14
- [verified working end-to-end] Report lost and turn it off. Published with the board post unticked. Poster went live, the public QR page showed LOST with last seen, and share buttons appeared. 'Poster viewed' alert email arrived at 3:05 PM PT. Turn off brought the page back to normal. Report shows 'cancelled' with last seen cleared. Screens: D-PETS-E2E-09, D-PETS-E2E-10
- [partially working] Message the owner (finder relay). Message stored and emailed to the owner at 3:03 PM PT with the finder's contact. The email links to /account, but the message isn't on Home or the Lost tab until a lost report is live (bug 26, test 50). Screens: D-PETS-E2E-04, D-HOME-E2E-01, D-PETS-06, D-PETS-E2E-10
- [screen/page verified, action not tested] Pet Vault sales page ($6.99 explanation). Price, renewal and cancel lines are clear. Screens: D-OUT-01, M-OUT-01
- [screen/page verified, action not tested] Keep page paywall and checkout. No checkout allowed. Screens: D-OUT-02, M-OUT-02
- [screen/page verified, action not tested] Home dashboard. No 'Today' card. The trip countdown sits on top, and the expired rabies isn't mentioned on Home. Screens: D-HOME-01..03, M-HOME-01..03
- [screen/page verified, action not tested] Pet passport card, print page, public page. Print dialog not run. Screens: D-PETS-07, D-PETS-12, D-PETS-15
- [broken] 'Passport ready' badge. Shows on Testy (rabies EXPIRED, 40%) and on a new pet with no rabies at all (20%). Screens: D-PETS-01, M-PETS-01, D-PETS-E2E-12
- [partially working] 'Next:' prompt. Asks for weight or a photo while rabies is expired or missing. Screens: D-PETS-01
- [screen/page verified, action not tested] Health: records list and Add a record.  Screens: D-PETS-03, M-PETS-03
- [screen/page verified, action not tested] Smart import ('Scan a vet record'). Shown live in Health as the 'Scan a vet record' fold (app/account/page.js:436, components/VetImport.js). An unauthenticated probe of /api/vet-import at 4:58 PM PT got 401 'Please sign in.' The route checks for an AI provider before it checks sign-in (it would return 503 NO_AI_PROVIDER otherwise), so a provider is configured. Storage holds 0 vet-import uploads ever, so it has never been used end to end. Not run, because that would write a record. Not working until test 97e passes. Screens: D-PETS-03
- [screen/page verified, action not tested] Vet verification ('Send to my vet'). Shown live in Health as 'Get these records vet-verified' with a 'Send to my vet' button when a vaccine is unconfirmed (components/PetIdV2.js:119–199, /api/vet-verify/request). Database, read-only: 1 request ever (Nov 14), never completed (used_at empty), 0 vet-confirmed records. Not sent. The 'vet-verified' wording conflicts with D12 'Confirmed by your vet'. Not working until a round trip passes. Screens: D-PETS-03
- [screen/page verified, action not tested] Share records (send by email). Sheet opened. Not sent. Screens: D-PETS-09, M-PETS-09
- [broken] Sent-records history. 403 on record_sends on every My Pets load. Cause: missing SELECT grant (see SQL). Screens: D-PETS-09
- [screen/page verified, action not tested] Care card for sitters. Panel opened. No link created. Screens: D-PETS-10, M-PETS-10
- [partially working] Emergency contact. The Lost tab says 'Add one in Passport details', but the Edit details panel we opened showed no emergency-contact field. Test 49 needs a retest. Screens: D-PETS-08, D-PETS-06
- [screen/page verified, action not tested] Lost flyer maker. Flyer download not run. Screens: D-PETS-13, M-PETS-13
- [partially working] Reminder emails (documents 30 and 7 days). Code only. No membership check (bug 19). Screens: D-ACCT-01
- [partially working] Vaccine and letter reminders. Code only. 30 days only. Spec says 30 and 7 (D10, test 38a).
- [screen/page verified, action not tested] Coming up visit reminder. Form shown. Not saved. Screens: D-PETS-03
- [screen/page verified, action not tested] My Trips: trip, steps, fee, carrier.  Screens: D-TRIPS-01..03, M-TRIPS-01..03
- [partially working] My Trips empty state (Travel Pass wording). Says 'A Travel Pass gives you every step … and the forms filled in. $14.99 per trip.' with a 'Get my pet ready to fly' button. That implies every trip needs a pass (bugs 38, 41; tests 85, 86). Screens: D-TRIPS-04, M-TRIPS-04
- [partially working] Service-dog DOT form. Code only. The test pet isn't a service dog. Print-only, nothing signed stored (bugs 27–29). 'official DOT form' still in ServiceAnimalTrack.js:92.
- [partially working] Account: membership, receipts, cancel. The comped account shows '$6.99 USD/mo', Stripe receipts and Cancel (bugs 24, 54). Business listings shown to pet owners (bug 49). Cancel not clicked. Screens: D-ACCT-01, D-ACCT-02, M-ACCT-01
- [partially working] Navigation and scrolling. Desktop has two navs: the header (My Trips, My Pets, Passport) and the page tabs (Home, My Trips, My Pets, Account). Phone has a header menu plus a bottom bar with different names (Home, Travel, Passport, Health, More). The page scrolls inside an inner box. Phone Health tab is about 4 screens long. Screens: D-NAV-01, D-NAV-03, M-NAV-01..04
- [screen/page verified, action not tested] Signed-in account that never had a membership (+firstrun). Home and Report lost open. Pets shows 'Join Pet Vault $6.99/mo' instead of records. This is a never-member account, not an Ended customer who paid before. Screens: D-HOME-04, M-PETS-14, D-ACCT-03
- [not built or disabled] Wallet passes. Buttons hidden. 'Add it to your phone' copy still on the passport-ready screen (bug 37).
- [not built or disabled] Connect My Vet. Card hidden. Client still queries pet_notices (403).
- [not built or disabled] Vets near arrival. Deferred by Nima until business partnerships exist. Must stay hidden (D11, test 94). Live My Trips currently shows 'Vets 4 near JFK'. Screens: D-TRIPS-01
- [not built or disabled] Grace period, INACTIVE passport, 12-month retention and deletion, Delete my account, export. Not found in code on main (B3, B4).

3. END-TO-END TEST RESULTS (Dec 10, 3:00–3:25 PM PT; QR recheck 4:57 PM PT; test accounts only)
- QR tag PDF: pass. 1 page, 21 tags, all decode to /id/testy-847a24, which opens Testy's page. The D4 note isn't in the PDF.
- Message the owner: stored and emailed to the owner at 3:03 PM PT with the finder's contact. Not visible on Home or the Lost tab until a lost report was live (bug 26).
- Report lost: pass. Poster live, public page showed LOST and last seen, 'poster viewed' alert email at 3:05 PM PT. Turned off: page back to normal, report cancelled, last seen cleared. The local board post was left unticked, so that path wasn't tested.
- Documents: pass. Upload, save, view (identical bytes through a signed link), in-page delete confirm, row and storage object removed.
- Second pet: pass. Added through the passport maker, edited weight and colour (kept after reload), removed with an in-page confirm.
- QR PDF recheck (4:57 PM PT, read-only download as the test account): the HTML tag sheet shows 'Digital pet ID. Not a government ID.'; the PDF doesn't (pdftotext: 0 matches). So the QR PDF is partially working: the codes work, but the D4 line is missing.
Test data: Created and cleaned up: test document (deleted, storage too); QA lost report (turned off, status cancelled, last seen cleared); today's QA finder message (deleted; one Nov 30 audit message from Sisqo remains); second pet 'QA Cat' twice (first removed before the edit saved, then re-created, edited and removed). Account back to 1 pet and 0 documents. Left in place: the guest passport draft 'Biscuit' for 6dpq5mtb+vault1210@ (no account exists until payment; the site holds it 7 days); a new password on 6dpq5mtb+firstrun@ (set through its own reset email to sign in for screenshots, stored at work/.pw-firstrun, chmod 600). Earlier test review and Nov 30 audit data untouched.

4. SQL-1: record_sends READ ACCESS (verified against the code; for Nima's approval, not run)
Verdict: PASS. Both client reads of record_sends name their columns explicitly. Neither uses select('*'). Each asks only for columns inside the proposed grant, and filters and sorts only on columns inside it. The client never inserts, updates or deletes record_sends: the two server routes use the service-role client, which this grant doesn't affect, and the insert has no .select(), so nothing is returned. SQL-1 stays exactly as proposed. No code change is needed for SQL-1.
Every read of record_sends in app code, quoted:
components/ShareRecordsSheet.js:22
    supabase.from("record_sends").select("id,to_name,to_email,sent_at,received_at").eq("pet_id", pet.id).order("sent_at", { ascending: false }).limit(5).then(({ data }) => setRows(data || []));
  Selects id, to_name, to_email, sent_at, received_at. Filters pet_id, sorts sent_at. All 7 inside the grant.
components/account/HomeParts.js:187
        supabase.from("record_sends").select("id,pet_id,to_name,to_email,received_at").eq("user_id", userId).gte("received_at", since).order("received_at", { ascending: false }).limit(5),
  Selects id, pet_id, to_name, to_email, received_at. Filters user_id and received_at, sorts received_at. All inside the grant.
Server only (service role, not affected): app/api/share-records/route.js:46  sb.from("record_sends").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("sent_at", since)
  app/api/share-records/route.js:127  sb.from("record_sends").insert({ user_id, pet_id, to_email, to_name, doc_ids, include_summary, note, token_hash })  (no .select(), so no returning)
  app/api/share-records/received/route.js:24  sb.from("record_sends").select("id,user_id,pet_id,to_name,to_email,received_at").eq("token_hash", hash)
  app/api/share-records/received/route.js:27  sb.from("record_sends").update({ received_at }).eq("id", send.id).is("received_at", null)
  sb comes from requireUser() → serviceClient() (lib/paidUser.js:8, lib/serverEmail.js:14–15) and serviceClient() (received/route.js:22).
No other reads: grep for record_sends across app/, components/ and lib/ finds only these 6 lines (migrations excluded).
Why the 403 happens: Migration 20261125224020 'vault_share_reminders_inbox' (Nov 25) created record_sends and pet_notices with RLS on, owner-only SELECT policies ('owner reads': auth.uid() = user_id) and 'revoke all … from anon', but never granted SELECT to authenticated. In the public schema, default privileges for tables created by postgres give authenticated only TRUNCATE, REFERENCES and TRIGGER (the 'Dxtm' ACL). So authenticated has no SELECT (has_table_privilege = false), Postgres refuses the query before RLS runs, and the API returns 403. The policies are fine; the grant is missing. record_sends has 2 rows and pet_notices has 0.
-- SQL-1, for Nima's approval, not run
grant select (id, user_id, pet_id, to_name, to_email, sent_at, received_at)
  on table public.record_sends to authenticated;
What it changes: Lets signed-in users read those 7 columns only. The existing policy limits rows to their own (auth.uid() = user_id). token_hash, doc_ids, note and include_summary stay unreadable. No insert, update or delete for users (the server route uses the service role). anon stays with no access. user_id is included because Home filters on it. The owner-only RLS policy 'owner reads' (auth.uid() = user_id) is kept as is. Access is not broadened.
-- Rollback for SQL-1, for Nima's approval, not run
revoke select (id, user_id, pet_id, to_name, to_email, sent_at, received_at)
  on table public.record_sends from authenticated;
-- Read-only verification. Run before (expect the 'before' values) and after SQL-1. Nothing here writes.
-- 1. Column grants for authenticated: before 0 rows; after exactly 7 rows, all SELECT
select column_name, privilege_type from information_schema.column_privileges
 where table_schema = 'public' and table_name = 'record_sends' and grantee = 'authenticated' order by 1;
-- 2. Sensitive columns stay closed (all false before and after)
select c, has_column_privilege('authenticated', 'public.record_sends', c, 'SELECT')
  from unnest(array['token_hash','doc_ids','note','include_summary']) c;
-- 3. No table-wide SELECT, no writes for authenticated (all false before and after)
select has_table_privilege('authenticated','public.record_sends','SELECT') as table_select,
       has_table_privilege('authenticated','public.record_sends','INSERT') as ins,
       has_table_privilege('authenticated','public.record_sends','UPDATE') as upd,
       has_table_privilege('authenticated','public.record_sends','DELETE') as del;
-- 4. anon still has nothing (false, false)
select has_table_privilege('anon','public.record_sends','SELECT'), has_any_column_privilege('anon','public.record_sends','SELECT');
-- 5. The owner-only policy is unchanged: one row, 'owner reads', SELECT, (auth.uid() = user_id)
select policyname, cmd, roles, qual from pg_policies where schemaname = 'public' and tablename = 'record_sends';
-- 6. Row scope as a test user, rolled back (others must be 0)
begin;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"<test user id>","role":"authenticated"}', true);
select count(*) as visible, count(*) filter (where user_id <> '<test user id>') as others from public.record_sends;
rollback;
-- 7. In the app, as a 6dpq5mtb+<tag> test account: My Pets and Home load with no 403 for record_sends in the network log, and the Share records sheet lists recent sends.
Read-only check at 4:58 PM PT, Dec 10: authenticated still has no SELECT (has_table_privilege = false). The only policy is 'owner reads', SELECT, (auth.uid() = user_id). Nothing was changed.
pet_notices: no SQL proposed. Connect My Vet is disabled, so the clean fix is to stop the client reading it (components/account/HomeParts.js:186 queries pet_notices on every Home load). The server route /api/pet-notices already reads it with the owner check for when Connect My Vet launches. A grant can be proposed then.
Side finding, not part of the plan and not proposed for change: authenticated holds TRUNCATE, REFERENCES and TRIGGER on both tables through the default ACL. TRUNCATE isn't reachable through the Supabase API. Listed for Nima's awareness only. Future tables need explicit grants in their own migration, reviewed under D15.

5. MEMBERSHIP-STATE TEST MATRIX (spec B3, B4, B5; tests unchanged)
A signed-in customer who never had a membership is not an Ended customer who paid before. The +firstrun evidence is labelled 'never-member proxy' and proves nothing about Ended. Every Ended, Grace, rejoin and Travel Pass-after-end behavior stays unverified until a 6dpq5mtb+<tag> test account reaches that state through Stripe test mode on the preview, never through DB writes. All spec tests (30–51, 38a, 44a, 44b, 46a, 47a) are kept unchanged.
- Active membership (paid, comp, cancelled before end) | Status: Comp path verified live (6dpq5mtb+vault@ status active). Paid path code only: Stripe 'active' sets the membership | Tests: 30–32 context, 47 | Evidence: Verified live (comp only) | To test live: Stripe test mode on the stage1-money preview, plus preview access for Sisqo
- Failed payment, full 7-day grace | Status: Not built: past_due ends access at once (bug 23) | Tests: 30, 31 | Evidence: Code only | To test live: Stripe test card and a Stripe test clock on the preview
- Cancelled while the paid period runs | Status: Code looks right: Stripe keeps 'active' until period end. 'Ends [date]' banner and email not found | Tests: 32, 9e | Evidence: Code only | To test live: Stripe test-mode cancel on the preview
- Ended: records and documents read-only for 12 months | Status: Broken in code: an ended membership is treated as no access (bug 16). Live, a signed-in account that never had a membership sees 'Join Pet Vault' instead of records. That shows the never-member path only, not what an Ended customer sees. | Tests: 36 | Evidence: Never-member proxy only (not Ended evidence). Ended behavior: unverified | To test live: A test account that really reaches Ended through Stripe test mode (no DB writes)
- INACTIVE passport and /verify | Status: Not built: no INACTIVE state. /verify ignores membership (bugs 14, 15, 21) | Tests: 33, 34, 35 | Evidence: Code only | To test live: Ended test account on the preview
- Editing, adding, sharing and new DOT forms disabled after end | Status: Not built as read-only (everything is blocked instead) | Tests: 36, 71 | Evidence: Code only | To test live: Ended test account; a service-dog test pet
- QR ID and lost-pet safety keep working | Status: Report lost opened for the never-member account (live). Flyer blocked for ended members in code (bug 17). The public page has a lapsed 'basic' mode in code. | Tests: 37 | Evidence: Never-member proxy plus code (not Ended evidence). Ended behavior: unverified | To test live: Ended test account
- Finder messages and lost alerts | Status: Relay email and poster-view alert verified live (member). Messages only visible during a live report (bug 26) | Tests: 37, 50, 97d | Evidence: Verified live (member state) | To test live: Repeat as an Ended account
- Ordinary reminders stop | Status: Broken in code: no membership check (bug 19) | Tests: 38 (38a for Active) | Evidence: Code only | To test live: Cron dry run on the preview with an Ended account
- Rejoin within 12 months: same passport and records | Status: Untested. Nothing deletes passports today, so likely kept | Tests: 42 | Evidence: Untested | To test live: Ended account rejoining in Stripe test mode
- Deletion after 12 months keeps the minimal QR profile | Status: Not built (no retention job) | Tests: 43, 44, 44a, 44b | Evidence: Code only | To test live: Test clock or a scheduled-job dry run on the preview (approved)
- Customer-requested full deletion removes the QR profile | Status: Not built (no 'Delete my account') | Tests: 45 | Evidence: Code only | To test live: Built feature on the preview with a +tag account
- Paid Travel Pass works for its own trip without reactivating Pet Vault | Status: Broken in code: a paid trip opens all of Pet Vault until 7 days after travel (bugs 20, 56) | Tests: 40, 41 | Evidence: Code only | To test live: Stripe test-mode Travel Pass on an Ended account (preview)
Summary: 13 behaviors. Verified live: 2 (member or comp state only). Never-member proxy: 2 (not Ended evidence). Code only: 8. Untested: 1. To test live: the stage1-money preview with Stripe test mode and test clocks, preview access for Sisqo, and +tag accounts driven into each state by Stripe events.

6. ADAPTIVE FIRST-RUN CHECKLIST (Phase F, item F4; the emergency-contact step depends on A9)
- Step 1, Add or confirm rabies: ticked when the pet has a rabies record or document that isn't expired. Shows 'Rabies expired, add the new one' when expired. Never asks if valid rabies is already on file.
- Step 2, Prepare the QR tag: two separate facts. 'Tag PDF downloaded' (recorded automatically) never ticks the step. The step ticks only when the owner taps 'It's printed and on the collar'. Until then it shows 'Downloaded on [date]. Printed and on the collar?'.
- Step 3, Add an emergency contact: ticked when the pet has an emergency contact. Skipped if already there.
- When all three are done, the checklist disappears. If an owner has several pets, it shows per pet only for pets with open steps.

7. TRAVEL PASS WORDING
Use only approved rules. Most trips are included in Pet Vault. A Travel Pass ($14.99 one-time) applies only when the trip needs extra preparation within the approved scope and PetPassGo actually helps with it: leaving the U.S. and the return, entering Hawaii, cargo, Puerto Rico and the USVI once their help is built, and airline paperwork beyond the standard DOT form when PetPassGo gives meaningful help (A2, A3, B2.2, D3). Never a charge for unverified requirements or help not yet built (D17). Never for step counts (A5), switching airlines (D8) or two U.S. airlines (A7). The service-dog DOT and Relief forms are always included in Pet Vault (B2.3). In-Vault copy: 'Most trips are included in Pet Vault. Some need a Travel Pass for extra preparation.' (test 86), with a 'Check your trip' button.

8. VAULT COPY CHECK AGAINST THE SPEC
- 'Vet Verified records': Keep page, 'passport is ready' email, Benny. Fix: Remove (B10, bug 39, test 85)
- 'Gate Ready': Same, plus TrainingCard. Fix: Remove; travel mode only as part of Pet Vault (A24, bug 40, test 88)
- 'Bring Me Home tag': Keep page, email. Fix: Use 'QR tag' (bug 39, test 85)
- 'add it to your phone': Passport-ready screen. Fix: Remove until Wallet launches (bug 37)
- 'official DOT form': ServiceAnimalTrack.js:92. Fix: 'the DOT form' (bug 42)
- 'forms filled in' / every trip needs a pass: My Trips empty state. Fix: Test 86 line plus 'Check your trip' (bugs 38, 41)
- 'not a government document' in the app: Passport tab, /verify. Fix: Only FAQ, Terms and printed tag sheet (D4, bug 42)
- 'Coming soon': VetConnectCard, Wallet buttons (hidden). Fix: Remove (bug 52)
No new promises added.

9. SPEC CROSS-CHECK: MISMATCHES (not silently changed)
1. Spec commit: the old blueprint cited 9f12a6b. The approved version is f16b322 (Dec 2, 12:36pm PT). Only the status paragraph changed. All IDs now cite f16b322.
2. Bug 56 was cited under finder messages. In B11, bug 56 is the '7 days after you fly' access promised in Account (it pairs with bug 20). Moved to A5.
3. Comp wording: the old A6 proposed 'Included by PetPassGo'. Spec B3.11 and test 47 say 'Pet Vault, complimentary until [date]', no price. Corrected (A7).
4. /verify wording: the old A1 proposed a 'neutral not current line'. Spec B3.6 and test 35 say 'This passport isn't active', no green tick, Pacific-time date (bug 15 added). Corrected.
5. Business listings: the old E3 kept them in the Account order. Bug 49 and test 96 (Stage 7) say they're hidden for pet owners while Discover is off. Removed from the proposed order (E3, F6).
6. Bug 57 ('registered') is in components/home/VaultCluster.js, the homepage demo. That's outside Pet Vault scope and the homepage is frozen. Left to Stage 6 as written; not in this plan.
7. Vaccine 7-day reminders have their own test, 38a (Stage 3). The old blueprint cited only B6.3 and D10. Added.
8. Bug 42 also covers the not-a-government note inside the app (D4: FAQ, Terms and printed tag sheet only). Live, the Passport tab and /verify show it. The old blueprint missed this; now C3. Separately, the downloadable QR tag PDF lacks the D4 note that the HTML tag sheet has. Flagged for Nima, no change proposed.
9. Bug 18 (emergency contact): the old blueprint said it 'looks fixed'. The Edit details panel showed no such field today. Test 49 needs a real retest.
10. Vets near arrival: D11 and test 94 require them hidden, but live My Trips shows 'Vets 4 near JFK'. Per Nima: deferred and kept hidden; no lookup work (E1).
11. Bugs 48 and 49 (tests 95, 96) weren't in the old plan. Added to Phase E.
12. The old B5 claimed document actions use browser pop-ups. Live, delete uses an in-page confirm; alert() appears only on errors. Narrowed and folded into F5.
13. B1 (badge) and B2 (Next prompt) come from the Nov 25 audit and aren't in B11. They have no stage or spec test, so they moved out of the Stage 3 phase into Phase U for Nima to assign. B5 (pet_notices read) moved there too.
14. First-run checklist (F4) is Nima-approved direction (pt626u point 6), not in the spec. Phase F has no numbered tests yet. 'Printed' vs 'downloaded' may need one stored flag per pet: that's SQL under D15.
15. The record_sends 403 isn't a numbered bug. It affects B12 'sending records' and test 97e, a Stage 7 regression test. The previous revision put it in Stage 3; it is now E5 (Stage 7), and depends on SQL-1. Nima can move it earlier.
16. Phase letters changed: old E (visual) is now F to match spec section F; old F (retest) is now G; new E holds the Stage 7 Vault items.
17. Test 48 (11 MB upload, B6.1, A21) is a Stage 3 test that was missing from the plan. Smart import caps at 6 MB today. Added as A13.
18. The previous A3 listed test 97d, which belongs to the Stage 7 regression. A3 now lists 37 and 50, and 97d is re-run in Stage 7.
19. The previous A8 mixed four jobs: the public-page rule (bug 25), emergency contact (bug 18), retention and deletion (B4.1–B4.3, B4.5), and export (B4.4). All four are Stage 3 in f16b322, but they are separate jobs, so they are split into A8–A12. Their Terms, Privacy and FAQ wording is a Stage 6 job (test 89) and is now C8.
20. The QR tag PDF lacks 'Digital pet ID. Not a government ID.' (D4: the line stays on the printed tag sheet). No numbered test checks the PDF; test 89 covers FAQ and Terms only. Added as C6 (Stage 6, bug 42 family), with a proposed lettered test for Nima to number.
21. 'Send to my vet' sits in a card titled 'Get these records vet-verified'. Bug 39 and D12 allow only 'Confirmed by your vet'. Added as C7 (Stage 6, test 88a).
22. Cancel 'Ends [date]' banner and email (B3.4, test 32) had no plan item. Added as A15 (Stage 3).
23. Grace (A6) and comp (A7) are Stage 3 in f16b322 (bugs 23, 24, 54). The 'Pet Vault, complimentary until [date]' line (test 47) is Stage 3. Moving it to the top of a Membership-first Account is Phase F (F6). The emergency-contact step in the first-run checklist is Phase F (F4) and depends on A9.

10. APPROVED STRUCTURE AND WHERE EVERYTHING LIVES
- Tabs: Home · Pets · Trips · Account, the same words on desktop and phone, one nav per device.
- Home: one Today card (the single most urgent thing), the adaptive checklist while steps are open, pet cards with honest status, quick actions (Check your trip, Pet ID & QR tag, Report lost, Add a record).
- Pets › one pet: Passport & ID · Health & Records · Sharing · If Lost · About. Nothing removed.
  - Health & Records: Vaccines & records, Documents, Coming up, Scan a vet record, Ask your vet to confirm (Send to my vet), Vet & care, plus weight, microchip and Find a vet as today. Scan and Send show as working only after E6 passes. Connect My Vet: off, not shown, separate from Send to my vet.
  - Sharing: Send records (needs SQL-1 for the history), care card.
  - About: story, training, 'Trips flown' (completed trips only; upcoming trips labelled Upcoming).
- Account: Membership first, then Reminders and email, Help, Feedback, Log out. Business listings hidden while Discover is off (bug 49).
- Trips: the trips list, the approved Travel Pass line, 'Check your trip'. No vets near arrival.

11. STAGE MAPPING AGAINST f16b322 (item | stage | spec line)
Stage order from the spec: 0 Approvals · 1 Money (bugs 1–8) · 2 Eligibility (9–13, 55) · 3 Membership states, retention and safety (14–26, 54, 56; tests 30–51) · 4 DOT signing (27–29; tests 52–71) · 5 Flight checker (30–35) · 6 Copy, FAQ, Terms, emails (36–43, 51–53, 57; tests 85–90) · 7 Remaining trip bugs and full regression (44–49; tests 91–97k) · Phase F visual only after Stage 7 and Nima's sign-off.
Checked items: grace = bug 23, B3.3, tests 30–31 → Stage 3 (A6). Complimentary = bugs 24 and 54, B3.11, tests 47–47a → Stage 3 (A7); its Account placement is F6. Emergency contact = bug 18, B5.3, test 49 → Stage 3 (A9); its checklist step is F4. Retention and deletion = B4.1–B4.5, tests 43–46a → Stage 3 (A10–A12); its Terms, Privacy and FAQ copy is test 89 → Stage 6 (C8).
| Item | Stage | Spec source |
|---|---|---|
| A1 /verify follows membership | 3 | B3.1, B3.6; bugs 14, 15; A11; tests 35, 42, 44 |
| A2 Ended members: read-only Vault for 12 months | 3 | A10, A11, A12; B3.5, B3.7; bugs 16, 21; tests 33, 34, 36 |
| A3 QR, lost tools and finder messages in every state | 3 | A14; B5.1, B5.2; bugs 17, 26 (B11, Stage 3); tests 37, 50 (97d is re-run in the Stage 7 regression) |
| A4 Reminders stop at the end, except lost-pet alerts | 3 | B3.8; bug 19; tests 38 |
| A5 Travel Pass trip access and the share link | 3 | A16; B3.10; D14; bugs 20, 22, 56; tests 39, 40, 41 |
| A6 7-day grace after a failed card | 3 | A9; B3.3; bug 23; tests 30, 31 |
| A7 Comp accounts | 3 | B3.11; D5; bugs 24, 54; tests 47, 47a |
| A8 Public-page access rule matches the app | 3 | B11 bug 25 (Stage 3); B3.1; tests 51 |
| A9 Emergency contact field in the pet's details | 3 | B11 bug 18 (Stage 3); B5.3; tests 49 |
| A10 12-month retention, warning emails, scheduled deletion and the minimal QR profile | 3 | B4.1, B4.2, B4.3, B4.5; B5.1; C11; A13, A15; tests 43, 44, 44a, 44b |
| A11 'Delete my account' | 3 | B4.3 (last sentence); tests 45 |
| A12 Export on request | 3 | B4.4; C11; tests 46, 46a |
| A13 One 10 MB upload limit with 'Use a file under 10 MB.' | 3 | B6.1; A21; tests 48 |
| A14 Vaccine and letter reminders at 30 and 7 days | 3 | B6.3; D10 (Stage 3 test 38a); tests 38a |
| A15 Cancel: 'Ends [date]' banner and email | 3 | B3.2, B3.4; tests 32 |
| D1 Electronic signing, stored, in the pet's records | 4 | A19, A20; B7; bugs 27, 28, 29; tests 52–71 (Vault-facing: 66, 70, 71) |
| C1 Remove 'Vet Verified records', 'Gate Ready', 'Bring Me Home tag' | 6 | B10; A24; bugs 39, 40; tests 85, 88 |
| C2 No Wallet hints | 6 | B10; B3.12; bug 37; tests 85 |
| C3 'official DOT form' and the in-app not-a-government note | 6 | B10; D4; bug 42; tests 85, 89 |
| C4 No 'Coming soon' strings | 6 | B10; bug 52; tests 85 |
| C5 Travel Pass wording in the Vault | 6 | A2, A3; B2.2, B2.3; B10; D3, D8, D17; bugs 38, 41; tests 85, 86, 87a |
| C6 QR tag PDF prints 'Digital pet ID. Not a government ID.' (required fix) | 6 | D4; B11 bug 42 (Stage 6); test 89 covers FAQ and Terms only; tests New lettered test, number for Nima to assign: as a 6dpq5mtb+<tag> test account, open /account/tags, click 'Download prin |
| C7 'Send to my vet' wording follows D12 | 6 | D12; B10; bug 39; tests 85, 88a |
| C8 Terms, Privacy and FAQ match grace, retention and deletion (copy half of A6 and A10–A12) | 6 | B3, B4, D4, D16; tests 89 |
| E1 Keep vets near arrival hidden (deferred) | 7 | D11; bug 47; tests 94 |
| E2 'Open the passport' on a trip opens the owner's passport | 7 | bug 48; tests 95 |
| E3 No business listings for pet owners while Discover is off | 7 | bug 49; tests 96 |
| E5 Sent-records history loads | 7 | B12 'sending records'; test 97e (Stage 7). Not a numbered bug; tests 97e |
| E6 Scan a vet record and Send to my vet: prove they work before presenting them | 7 | B12; test 97e (rabies scan reads a test certificate); D12; test 88a; tests 97e for Scan a vet record |
| E4 B12 regression | 7 | B12; tests 97, 97a–97k |
| F1 Four tabs, same everywhere: Home, Pets, Trips, Account | Phase F | F; Nima pt626u; tests Phase F test plan (none numbered yet) |
| F2 One scrolling page | Phase F | F; tests Phase F |
| F3 Home: one Today card, pet cards, quick actions | Phase F | F; pt626u; tests Phase F |
| F4 Adaptive first-run checklist | Phase F | F; pt626u point 6; tests Phase F: a pet with rabies on file skips step 1; downloading the PDF doesn't tick 'on the collar' |
| F5 Pet sections grouped by job | Phase F | F; B12; tests Phase F, then 97 regression |
| F6 Account: Membership first | Phase F | F; pt626u; tests Phase F |
| F7 Accessibility acceptance (known findings from the Nov 30 audit only, no new audit) | Phase F | F; Nov 30 Sisqo Pet Vault audit (Accessibility and mobile); pt626u; tests (1) Tap targets: every visible button and link in Home, Pets (each section), Trips and Account measures at least 44×44 p |
| B1 An honest status badge | Not in spec: Nima assigns | Nov 25 audit; not in B11 (see mismatches); tests No spec test number |
| B2 Next prompt puts rabies first | Not in spec: Nima assigns | Nov 25 audit; tests No spec test number |
| B5 Stop the pet_notices read while Connect My Vet is off | Not in spec: Nima assigns | Connect My Vet disabled (never a working feature); tests No 403 in the console on Home |
| G1 Rerun this table and the membership matrix | every stage | E (stage exits); tests All numbered tests of the stage |

12. PHASED PLAN (P1 = must, P2 = should; order number in brackets)

Phase A: Membership states, retention and safety (Stage 3 only)
When: Stage 3, after Stages 1 and 2 pass and Nima approves the Stage 3 plan. stage1-money (7b515df) is fixed (12a), reviewed and merged first. Type: Functionality and payment.
A1 [P1 · 1] (Stage 3) /verify follows membership
  Customer problem now: /verify shows VALID with a green tick for any matching number and code, and the date is in UTC
  Experience instead: Active (paid, comp, grace, cancelled-before-end) shows valid. Ended shows 'This passport isn't active' with no green tick. Deleted shows 'This passport is no longer active'. Issue date in Pacific time
  Files: app/verify/page.js, the one membership-state server function (B3.1)
  Depends on: B3.1 state function
  Spec: B3.1, B3.6; bugs 14, 15; A11
  Acceptance tests: 35, 42, 44
  SQL for Nima: none expected
  Screens: none (code) | Mockups: —
A2 [P1 · 2] (Stage 3) Ended members: read-only Vault for 12 months
  Customer problem now: An ended member is treated like a non-member: Pets shows 'Join Pet Vault' instead of their records (seen on the no-membership test account)
  Experience instead: Records and documents open and download. Add, edit and share are disabled with a reason. INACTIVE passport with Nima's exact A12 message and one 'Rejoin Pet Vault' button. Print and save image blocked, even by typing the print address
  Files: lib/access.js (usePetAccess), app/account/page.js, components/pets/PetHero.js, app/account/passport/print/page.js
  Depends on: A1
  Spec: A10, A11, A12; B3.5, B3.7; bugs 16, 21
  Acceptance tests: 33, 34, 36
  SQL for Nima: none expected
  Screens: M-PETS-14, D-PETS-14 | Mockups: —
A3 [P1 · 3] (Stage 3) QR, lost tools and finder messages in every state
  Customer problem now: The flyer is blocked for ended members (code). Finder messages show only while a lost report is live (seen today: the email arrives, the dashboard shows nothing)
  Experience instead: QR page, Report lost, tag sheet, flyer, scan alerts and finder messages work in every state before deletion. Messages readable with no live report
  Files: components/LostPanel.js, app/lost-flyer/page.js, app/id/[petId]/page.js, components/account/HomeParts.js
  Depends on: A1
  Spec: A14; B5.1, B5.2; bugs 17, 26 (B11, Stage 3)
  Acceptance tests: 37, 50 (97d is re-run in the Stage 7 regression)
  SQL for Nima: Possibly, if the finder_messages read rule changes (show Nima first, D15)
  Screens: D-PETS-06, D-PETS-E2E-10, D-HOME-E2E-01 | Mockups: MK-PET-LOST-D/M
A4 [P1 · 4] (Stage 3) Reminders stop at the end, except lost-pet alerts
  Customer problem now: The cron sends document reminders without checking membership
  Experience instead: No ordinary reminders after the end. One 'what still works' email
  Files: app/api/cron/reminders/route.js
  Depends on: A1
  Spec: B3.8; bug 19
  Acceptance tests: 38
  SQL for Nima: none
  Screens: — | Mockups: —
A5 [P1 · 5] (Stage 3) Travel Pass trip access and the share link
  Customer problem now: A paid trip opens all of Pet Vault until 7 days after travel, and Account promises it. Travel-mode links ignore membership and last up to 30 days
  Experience instead: A paid trip stays usable for that trip only, through its return date. The passport stays inactive. The pet-level /check link stops when membership ends (D14)
  Files: lib/access.js, lib/tripAccess.js, app/check/[token]/page.js, app/account/page.js
  Depends on: A1
  Spec: A16; B3.10; D14; bugs 20, 22, 56
  Acceptance tests: 39, 40, 41
  SQL for Nima: Maybe for link expiry (D15)
  Screens: — | Mockups: —
A6 [P1 · 6] (Stage 3) 7-day grace after a failed card
  Customer problem now: past_due makes is_member false at once
  Experience instead: Everything works for 7 days with an 'Update your card' banner, then Ended
  Files: lib/stripeServer.js, supabase is_member(), lib/access.js
  Depends on: Stage 1 merged (stage1-money) and Stripe test mode with a test clock on the preview. Open check from the spec: Stripe's retry schedule must fit inside the 7 days (B3.3)
  Spec: A9; B3.3; bug 23
  Acceptance tests: 30, 31
  SQL for Nima: Likely (is_member function change, D15)
  Screens: — | Mockups: —
A7 [P1 · 7] (Stage 3) Comp accounts
  Customer problem now: The team QA account shows 'member ($6.99 USD/mo)', Stripe receipts and Cancel. It has no end date
  Experience instead: 'Pet Vault, complimentary until [date]', no price, granted only from admin with reason, end date and audit. QA account ends 30 days after Phase 1 sign-off. Personal Gmail comp unchanged (D5)
  Files: app/account/page.js (billing block), admin grant page, comp_emails path
  Depends on: —
  Spec: B3.11; D5; bugs 24, 54
  Acceptance tests: 47, 47a
  SQL for Nima: Yes (audit and end date; D15)
  Screens: D-ACCT-01, M-ACCT-01 | Mockups: MK-ACCT-D/M
A8 [P1 · 8] (Stage 3) Public-page access rule matches the app
  Customer problem now: The public-page rule in SQL differs from the app (bug 25).
  Experience instead: One rule, read from the B3.1 state, for the public page and the app.
  Files: app/id/[petId]/page.js, lib/access.js, the SQL access function (shown to Nima first)
  Depends on: A1
  Spec: B11 bug 25 (Stage 3); B3.1
  Acceptance tests: 51
  SQL for Nima: Yes (D15), shown to Nima before it runs
  Screens: D-PETS-15, M-PETS-15 | Mockups: —
A9 [P1 · 9] (Stage 3) Emergency contact field in the pet's details
  Customer problem now: The Lost tab says 'Add one in Passport details', but Edit details has no emergency-contact field (bug 18; Nov 30 audit).
  Experience instead: A field in the pet's details that can be added after the passport is issued; finders see it only when the owner allows.
  Files: app/account/page.js (Edit details), app/id/[petId]/page.js, pets table column if missing (SQL to Nima)
  Depends on: —
  Spec: B11 bug 18 (Stage 3); B5.3
  Acceptance tests: 49
  SQL for Nima: Maybe, only if a column is missing (D15)
  Screens: D-PETS-05, M-PETS-05, D-PETS-08 | Mockups: MK-PET-ID-D/M, MK-PET-LOST-D/M
A10 [P1 · 10] (Stage 3) 12-month retention, warning emails, scheduled deletion and the minimal QR profile
  Customer problem now: No retention job, warning emails or minimal profile in code.
  Experience instead: Day 0 = Ended. Warnings on days 335 and 358 with download and rejoin links. On day 365, delete what B4.1 lists, retire the passport number, keep the minimal QR profile and relay (B4.3), and keep consent and payment records (B4.5).
  Files: a scheduled job (app/api/cron/*), app/id/[petId]/page.js, app/verify/*
  Depends on: A1, A2, A3
  Spec: B4.1, B4.2, B4.3, B4.5; B5.1; C11; A13, A15
  Acceptance tests: 43, 44, 44a, 44b
  SQL for Nima: Yes (D15)
  Screens: D-PETS-15 | Mockups: —
A11 [P1 · 11] (Stage 3) 'Delete my account'
  Customer problem now: Not in code.
  Experience instead: A warning that the tag will stop working, then everything is removed, including the QR profile.
  Files: app/account/page.js (Account), a server route
  Depends on: A10
  Spec: B4.3 (last sentence)
  Acceptance tests: 45
  SQL for Nima: Yes (D15)
  Screens: D-ACCT-01, M-ACCT-01 | Mockups: MK-ACCT-D/M (placement in Phase F)
A12 [P1 · 12] (Stage 3) Export on request
  Customer problem now: Not in code.
  Experience instead: From Account at any time: the C11 package by emailed link. The link and file are deleted after 7 days.
  Files: app/account/page.js, a server route, lib/recordsPdf.js
  Depends on: —
  Spec: B4.4; C11
  Acceptance tests: 46, 46a
  SQL for Nima: Maybe (D15)
  Screens: D-ACCT-01 | Mockups: MK-ACCT-D/M
A13 [P1 · 13] (Stage 3) One 10 MB upload limit with 'Use a file under 10 MB.'
  Customer problem now: Smart import stops at 6 MB (app/api/vet-import/route.js MAX = 6 MB). Not in the previous plan.
  Experience instead: 10 MB everywhere, with the exact message.
  Files: app/api/vet-import/route.js, components/VetImport.js, components/PetDocumentsCard.js
  Depends on: —
  Spec: B6.1; A21
  Acceptance tests: 48
  SQL for Nima: No
  Screens: D-PETS-04 | Mockups: MK-PET-HEALTH-D/M
A14 [P1 · 14] (Stage 3) Vaccine and letter reminders at 30 and 7 days
  Customer problem now: 30 days only
  Experience instead: 30 and 7 days, like documents
  Files: app/api/cron/reminders/route.js
  Depends on: A4
  Spec: B6.3; D10 (Stage 3 test 38a)
  Acceptance tests: 38a
  SQL for Nima: none
  Screens: — | Mockups: MK-ACCT-D/M
A15 [P1 · 15] (Stage 3) Cancel: 'Ends [date]' banner and email
  Customer problem now: Stripe keeps 'active' until period end, but no 'Ends [date]' banner or email was found.
  Experience instead: Full access until the period ends, a banner with the end date, and an email stating it.
  Files: app/account/page.js, app/api/stripe/webhook
  Depends on: Stage 1 merged; Stripe test mode on the preview
  Spec: B3.2, B3.4
  Acceptance tests: 32
  SQL for Nima: No
  Screens: D-ACCT-01, M-ACCT-01 | Mockups: MK-ACCT-D/M

Phase D: Service-dog DOT form
When: Stage 4. Type: Functionality.
D1 [P1 · 16] (Stage 4) Electronic signing, stored, in the pet's records
  Customer problem now: Print-only, nothing signed stored, Relief form only from a paid trip (code)
  Experience instead: As B7: signed insert-only record, saved to the pet and trip, included in Pet Vault
  Files: app/api/dot-form/route.js, lib/dotForm.js, components/pets/TrainingCard.js, components/ServiceAnimalTrack.js
  Depends on: Stage 3
  Spec: A19, A20; B7; bugs 27, 28, 29
  Acceptance tests: 52–71 (Vault-facing: 66, 70, 71)
  SQL for Nima: Yes (dot_form_signatures, D15)
  Screens: — | Mockups: MK-PET-ABOUT-D/M

Phase C: Truthful Vault copy
When: Stage 6 (copy only, Vault surfaces only; Nima approves wording, D16). Type: Copy.
C1 [P1 · 17] (Stage 6) Remove 'Vet Verified records', 'Gate Ready', 'Bring Me Home tag'
  Customer problem now: Sold on the keep page, in the 'passport is ready' email and by Benny
  Experience instead: Plain descriptions of working features. Travel mode only as part of Pet Vault
  Files: app/api/passport-draft/route.js, components/passport/BennyGuide.js, components/pets/TrainingCard.js
  Depends on: —
  Spec: B10; A24; bugs 39, 40
  Acceptance tests: 85, 88
  SQL for Nima: none
  Screens: D-OUT-02, M-OUT-02 | Mockups: —
C2 [P1 · 18] (Stage 6) No Wallet hints
  Customer problem now: 'add it to your phone' on the passport-ready screen
  Experience instead: Removed until Wallet launches
  Files: components/PassportReveal.js
  Depends on: —
  Spec: B10; B3.12; bug 37
  Acceptance tests: 85
  SQL for Nima: none
  Screens: D-PETS-E2E-12 | Mockups: —
C3 [P1 · 19] (Stage 6) 'official DOT form' and the in-app not-a-government note
  Customer problem now: 'We fill in the official DOT form' (ServiceAnimalTrack.js:92). 'A PetPassGo pet passport, not a government document.' shows inside the app
  Experience instead: 'the DOT form'. The note stays only in the FAQ, Terms and the printed tag sheet (D4)
  Files: components/ServiceAnimalTrack.js, the passport tab component
  Depends on: —
  Spec: B10; D4; bug 42
  Acceptance tests: 85, 89
  SQL for Nima: none
  Screens: D-PETS-07 | Mockups: —
C4 [P2 · 20] (Stage 6) No 'Coming soon' strings
  Customer problem now: Still in VetConnectCard.js:62 and the Wallet buttons (hidden)
  Experience instead: Removed
  Files: components/VetConnectCard.js, WalletButtons
  Depends on: —
  Spec: B10; bug 52
  Acceptance tests: 85
  SQL for Nima: none
  Screens: — | Mockups: —
C5 [P1 · 21] (Stage 6) Travel Pass wording in the Vault
  Customer problem now: My Trips empty state: 'A Travel Pass gives you every step … and the forms filled in. $14.99 per trip.' with a 'Get my pet ready to fly' button
  Experience instead: 'Most trips are included in Pet Vault. Some need a Travel Pass for extra preparation.' and a 'Check your trip' button. The service-dog DOT form stays included
  Files: app/account/page.js:1032, components/TravelPassDashboard.js
  Depends on: —
  Spec: A2, A3; B2.2, B2.3; B10; D3, D8, D17; bugs 38, 41
  Acceptance tests: 85, 86, 87a
  SQL for Nima: none
  Screens: D-TRIPS-04, M-TRIPS-04 | Mockups: MK-TRIPS-D/M
C6 [P1 · 22] (Stage 6) QR tag PDF prints 'Digital pet ID. Not a government ID.' (required fix)
  Customer problem now: The downloaded PDF lacks the notice. The HTML sheet has it (components/pets/TagSheet.js:73). lib/tagPdf.js never draws it. Rechecked Dec 10, 4:57 PM PT: pdftotext finds 0 matches.
  Experience instead: The printed sheet carries the exact D4 line, once, legible at print size. The line appears nowhere new (D4).
  Files: lib/tagPdf.js (draw the line under the header, lines 53–55), app/api/tag-pdf/route.js (unchanged), components/pets/TagSheet.js:73 (source wording)
  Depends on: —
  Spec: D4; B11 bug 42 (Stage 6); test 89 covers FAQ and Terms only
  Acceptance tests: New lettered test, number for Nima to assign: as a 6dpq5mtb+<tag> test account, open /account/tags, click 'Download print-ready PDF', then run: pdftotext <file>.pdf - | grep -cF 'Digital pet ID. Not a government ID.'  → prints 1 (exit code 0). Also check that the QR codes still decode to /id/<slug> (the same as today's pass). Re-run in the Stage 7 regression.
  SQL for Nima: No
  Screens: D-PETS-11, M-PETS-11 | Mockups: MK-PET-ID-D/M
C7 [P1 · 23] (Stage 6) 'Send to my vet' wording follows D12
  Customer problem now: The card says 'Get these records vet-verified' and 'Verified records show your vet's name…'. Bug 39 bans 'Vet Verified records'; D12 allows only 'Confirmed by your vet', and only on records a vet actually confirmed.
  Experience instead: The card reads as asking the clinic to confirm. 'Confirmed by your vet' appears only on confirmed records. The button keeps the name 'Send to my vet'.
  Files: components/PetIdV2.js:119–199 (VetVerifyAsk), app/vet-verify/[token]/VetVerify.js
  Depends on: E6 decides whether the card shows at all
  Spec: D12; B10; bug 39
  Acceptance tests: 85, 88a
  SQL for Nima: No
  Screens: D-PETS-03, M-PETS-03 | Mockups: MK-PET-HEALTH-D/M
C8 [P1 · 24] (Stage 6) Terms, Privacy and FAQ match grace, retention and deletion (copy half of A6 and A10–A12)
  Customer problem now: Today's Terms describe current rules.
  Experience instead: Copy matches the 7-day grace, 12 months read-only, what's deleted and kept, deletion emails, the minimal QR profile and relay, and the D4 note. Nima approves the wording (D16).
  Files: app/terms, app/privacy, lib/faq.js
  Depends on: A6, A10, A11, A12 built
  Spec: B3, B4, D4, D16
  Acceptance tests: 89
  SQL for Nima: No
  Screens: — | Mockups: —

Phase E: Stage 7 Vault items
When: Stage 7. Type: Functionality.
E1 [P2 · 25] (Stage 7) Keep vets near arrival hidden (deferred)
  Customer problem now: Live My Trips shows 'Vets 4 near JFK'
  Experience instead: Hidden. No lookup work until Nima pursues business partnerships
  Files: components/TravelPassDashboard.js
  Depends on: —
  Spec: D11; bug 47
  Acceptance tests: 94
  SQL for Nima: none
  Screens: D-TRIPS-01 | Mockups: MK-TRIPS-D/M (none shown)
E2 [P2 · 26] (Stage 7) 'Open the passport' on a trip opens the owner's passport
  Customer problem now: Opens the public page (bug list)
  Experience instead: Opens the owner's passport
  Files: components/TravelPassDashboard.js
  Depends on: —
  Spec: bug 48
  Acceptance tests: 95
  SQL for Nima: none
  Screens: — | Mockups: —
E3 [P2 · 27] (Stage 7) No business listings for pet owners while Discover is off
  Customer problem now: First item on the Account tab
  Experience instead: Hidden
  Files: app/account/page.js
  Depends on: —
  Spec: bug 49
  Acceptance tests: 96
  SQL for Nima: none
  Screens: D-ACCT-01, M-ACCT-01 | Mockups: MK-ACCT-D/M
E5 [P1 · 28] (Stage 7) Sent-records history loads
  Customer problem now: 403 on record_sends on every My Pets load. Owners can't see who already got records
  Experience instead: The last sends and 'Got them?' replies show for the owner only
  Files: SQL-1 (below), components/ShareRecordsSheet.js, components/account/HomeParts.js
  Depends on: Nima approves SQL-1 (D15). Can land earlier only if Nima moves it
  Spec: B12 'sending records'; test 97e (Stage 7). Not a numbered bug
  Acceptance tests: 97e
  SQL for Nima: SQL-1
  Screens: D-PETS-09, M-PETS-09 | Mockups: MK-PET-SHARE-D/M
E6 [P1 · 29] (Stage 7) Scan a vet record and Send to my vet: prove they work before presenting them
  Customer problem now: Both show on Health today. Neither has ever completed end to end (0 vet-import uploads; 1 vet-verify request, never confirmed). Smart import caps at 6 MB.
  Experience instead: Placement in the new layout: both stay in Pets › Health & Records (MK-PET-HEALTH), under Coming up. Send records stays in Pets › Sharing. Connect My Vet stays off, is not shown, and is separate from Send to my vet. Each card is shown as a working feature only after its test passes. Until then, Nima picks per card: hide it, or keep it with the honest fallback 'You can add everything by hand'.
  Files: components/VetImport.js, app/api/vet-import/route.js, lib/aiProvider.js, components/PetIdV2.js (VetVerifyAsk), app/api/vet-verify/*, app/account/page.js:434–437
  Depends on: A13 (10 MB), C7 (wording)
  Spec: B12; test 97e (rabies scan reads a test certificate); D12; test 88a
  Acceptance tests: 97e for Scan a vet record. For Send to my vet (no spec number yet, number for Nima): send to a 6dpq5mtb+vet test inbox, open the private link, confirm one record, and check the owner sees 'Confirmed by your vet' on that record only
  SQL for Nima: No
  Screens: D-PETS-03, M-PETS-03 | Mockups: MK-PET-HEALTH-D/M
E4 [P1 · 30] (Stage 7) B12 regression
  Customer problem now: —
  Experience instead: Every preserved feature still works
  Files: —
  Depends on: All stages
  Spec: B12
  Acceptance tests: 97, 97a–97k
  SQL for Nima: none
  Screens: whole package | Mockups: —

Phase F: Visual and usability (spec section F)
When: Only after Stage 7 passes and Nima signs off Phase 1. Plan and mockups first. Type: Visual and organization.
F1 [P2 · 31] (Stage Phase F) Four tabs, same everywhere: Home, Pets, Trips, Account
  Customer problem now: Two navs on desktop. Different names on phone. A header menu on top of the bottom bar
  Experience instead: One nav: a desktop header with 4 tabs, and a phone bottom bar with the same 4
  Files: components/SiteHeader.js (Vault pages only), components/MobileBottomNav.js, app/account/page.js
  Depends on: Stage 7 sign-off
  Spec: F; Nima pt626u
  Acceptance tests: Phase F test plan (none numbered yet)
  SQL for Nima: none
  Screens: D-NAV-01, M-NAV-01, M-NAV-02, M-NAV-04 | Mockups: all MK-*
F2 [P2 · 32] (Stage Phase F) One scrolling page
  Customer problem now: Content scrolls inside main.ppg-account-scroll (fixed-height .ppg-account-app)
  Experience instead: The body scrolls
  Files: app/account/page.js, global CSS
  Depends on: F1
  Spec: F
  Acceptance tests: Phase F
  SQL for Nima: none
  Screens: D-NAV-03, M-NAV-03 | Mockups: —
F3 [P2 · 33] (Stage Phase F) Home: one Today card, pet cards, quick actions
  Customer problem now: Trip countdown on top. Expired rabies not mentioned on Home
  Experience instead: One Today card with the single most urgent thing. Then pet cards with an honest status, then 4 quick actions (Check your trip, Pet ID & QR tag, Report lost, Add a record)
  Files: components/account/HomeParts.js
  Depends on: B1
  Spec: F; pt626u
  Acceptance tests: Phase F
  SQL for Nima: none
  Screens: D-HOME-01, D-HOME-02, M-HOME-01 | Mockups: MK-HOME-D/M
F4 [P2 · 34] (Stage Phase F) Adaptive first-run checklist
  Customer problem now: None. ActivationChecklist exists in code but isn't on Home
  Experience instead: Three steps (add or confirm rabies, prepare the QR tag, add an emergency contact). Finished steps are ticked automatically and never asked again. 'Downloaded the tag PDF' and 'printed and on the collar' are separate: only the owner's own confirmation marks it printed
  Files: components/PetIdV2.js (ActivationChecklist), components/account/HomeParts.js
  Depends on: B1 (Nima to stage), A9 (emergency contact)
  Spec: F; pt626u point 6
  Acceptance tests: Phase F: a pet with rabies on file skips step 1; downloading the PDF doesn't tick 'on the collar'
  SQL for Nima: Maybe one flag per pet for 'tag printed' (D15)
  Screens: D-HOME-04, M-HOME-04 | Mockups: MK-HOME-D/M
F5 [P2 · 35] (Stage Phase F) Pet sections grouped by job
  Customer problem now: Passport, Health (7 blocks), Docs, Lost, About. Share button on every tab
  Experience instead: Passport & ID · Health & Records (vaccines, documents, Coming up, vet and care) · Sharing (send records, care card, history) · If Lost · About (story, training and DOT form, trips flown). Nothing removed
  Files: app/account/page.js (PetCard), components/PetIdV2.js, components/PetDocumentsCard.js
  Depends on: F1
  Spec: F; B12
  Acceptance tests: Phase F, then 97 regression
  SQL for Nima: none
  Screens: D-PETS-01..10, M-PETS-01..10 | Mockups: MK-PETS, MK-PET-ID, MK-PET-HEALTH, MK-PET-SHARE, MK-PET-LOST, MK-PET-ABOUT
F6 [P2 · 36] (Stage Phase F) Account: Membership first
  Customer problem now: Order: Business listings, Help, Contact, Guarantee, Log out, then account and purchases, membership with Cancel next to Receipts, email settings, review box
  Experience instead: Membership (status, renewal date, receipts and payment method, quiet cancel link), Reminders and email, Help, Feedback, Log out
  Files: app/account/page.js
  Depends on: A7, E3
  Spec: F; pt626u
  Acceptance tests: Phase F
  SQL for Nima: none
  Screens: D-ACCT-01, D-ACCT-02, M-ACCT-01, M-ACCT-02 | Mockups: MK-ACCT-D/M
F7 [P1 · 37] (Stage Phase F) Accessibility acceptance (known findings from the Nov 30 audit only, no new audit)
  Customer problem now: Nov 30 audit (axe-core 4.10.2 plus manual checks): inactive bottom-nav labels #8A94A6 on white, 3.05:1 (needs 4.5:1, axe serious). Small tap targets: Change photo 30×30, privacy toggles 50×30, 'Show on Pet ID' and 'Remove' links 19 px tall, 'See all' and '+ Add another pet' 23 px, 'Cancel membership' 23 px. The desktop avatar menu doesn't close on Escape. The mobile menu stays open after a bottom-nav tap. The passport flip card nests buttons (axe serious). The finder message box has no label. Account skips a heading level (axe moderate). Navigation is inconsistent: two navs per device, and Home/Dashboard and Account/More/Account & billing aliases. Keyboard: Home was reachable by Tab with a 3 px focus ring; the rest is unchecked.
  Experience instead: Every new screen passes the checks below at 1440 px and on iPhone 14 (390 px).
  Files: components/MobileBottomNav.js, components/SiteHeader.js, app/account/page.js, components/PetIdV2.js (flip card), app/id/[petId]/page.js (finder box)
  Depends on: F1–F6
  Spec: F; Nov 30 Sisqo Pet Vault audit (Accessibility and mobile); pt626u
  Acceptance tests: (1) Tap targets: every visible button and link in Home, Pets (each section), Trips and Account measures at least 44×44 px at 390 px, including the 7 named above. (2) Inactive nav labels reach at least 4.5:1, and axe color-contrast shows 0 serious. (3) Keyboard: every control in the four tabs is reachable by Tab, in order, with a visible focus ring; axe nested-interactive shows 0; the finder box has a label. (4) Escape closes the avatar menu, every dialog and sheet, and returns focus to the control that opened it; the mobile menu closes after a nav tap. (5) Consistent navigation: one nav per device; the labels are exactly Home, Pets, Trips, Account everywhere (no Dashboard, More or My Pets aliases), and the active tab matches the page. (6) No horizontal overflow at 390 px: on each tab and each pet section, document.documentElement.scrollWidth ≤ 390, including with a long test email and pet name. (7) Account heading order passes axe.
  SQL for Nima: No
  Screens: D-NAV-01, M-NAV-01, M-NAV-02, M-NAV-04, D-NAV-03 | Mockups: MK-HOME-M, MK-PETS-M, MK-ACCT-M

Phase U: Not in the approved spec. Nima assigns a stage (not in any handoff until he does)
When: Nima decides. Suggested: B1 and B2 with Phase F (F3, F4); B5 as a small fix any time, since it only removes a read. Type: Unassigned.
B1 [P1 · 9] (Stage Not in spec: Nima assigns) An honest status badge
  Customer problem now: 'Passport ready' shows with expired rabies and with no rabies at all
  Experience instead: The badge reflects rabies and document status ('Rabies expired', 'Add rabies', 'Up to date'). The profile ring keeps its own label
  Files: components/pets/PetHero.js, components/account/HomeParts.js
  Depends on: —
  Spec: Nov 25 audit; not in B11 (see mismatches)
  Acceptance tests: No spec test number. Proposed check: Testy shows 'Rabies expired'; a new pet shows 'Add rabies'
  SQL for Nima: none
  Screens: D-PETS-01, M-PETS-01, D-PETS-E2E-12 | Mockups: MK-PETS-D/M, MK-PET-ID-D/M
B2 [P2 · 10] (Stage Not in spec: Nima assigns) Next prompt puts rabies first
  Customer problem now: 'Next: add weight' or 'add photo' while rabies is expired or missing
  Experience instead: Order: rabies, emergency contact, photo, microchip, weight
  Files: components/pets/PetHero.js
  Depends on: B1
  Spec: Nov 25 audit
  Acceptance tests: No spec test number
  SQL for Nima: none
  Screens: D-PETS-01 | Mockups: MK-HOME-D/M
B5 [P2 · 13] (Stage Not in spec: Nima assigns) Stop the pet_notices read while Connect My Vet is off
  Customer problem now: Home queries pet_notices and gets a 403 every load
  Experience instead: No query while Connect My Vet is disabled. No grant
  Files: components/account/HomeParts.js:186
  Depends on: —
  Spec: Connect My Vet disabled (never a working feature)
  Acceptance tests: No 403 in the console on Home
  SQL for Nima: none (code change instead of SQL)
  Screens: D-HOME-01 | Mockups: —

Phase G: Retest and hand back
When: After each stage. Type: Verification.
G1 [P1 · each stage] (Stage every stage) Rerun this table and the membership matrix
  Customer problem now: —
  Experience instead: Same five labels. Desktop and iPhone. +tag accounts only
  Files: —
  Depends on: —
  Spec: E (stage exits)
  Acceptance tests: All numbered tests of the stage
  SQL for Nima: none
  Screens: new package | Mockups: —

IDEAS PENDING NIMA (NOT IN SCOPE, DON'T BUILD)
- Offline pack
- Trust panel
- QR plus PDF bundle
- Two due dates per vaccine
- Vets near arrival (deferred until business partnerships exist)

13. SCREENSHOT AND MOCKUP INDEX
Nima holds the package ZIP (pet-vault-review-package-2026-12-10.zip) and the PDF (pet-vault-screens-and-mockups-2026-12-10-v2.pdf, 115 pages). They're too big for the repo. Emails and owner names are hidden. D- = desktop 1440 px, M- = iPhone 14 (390 px), MK- = wireframe proposal. v2 changed only MK-PET-HEALTH-D/M and MK-PET-ABOUT-D/M.
- D-HOME-01 | Home | Home dashboard, full page (this account also shows the expired-rabies state) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-HOME-01 | Home | Home dashboard, full page (this account also shows the expired-rabies state) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-HOME-02 | Home | Home, first screen only: what you see before scrolling (where the trip "Today"-style card sits) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-HOME-02 | Home | Home, first screen only: what you see before scrolling (where the trip "Today"-style card sits) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-HOME-03 | Home | Pet cards and quick-action shortcuts (crop) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-HOME-03 | Home | Pet cards and quick-action shortcuts (crop) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-HOME-04 | Home | Home for a signed-in customer with no membership (closest to a first visit we can reach without paying) | Signed-in customer with no membership (test account, 1 dog, no trips)
- M-HOME-04 | Home | Home for a signed-in customer with no membership (closest to a first visit we can reach without paying) | Signed-in customer with no membership (test account, 1 dog, no trips)
- D-HOME-E2E-01 | Home | Home right after a finder message arrived: no message shown (E2E test) | Comped member (first screen only)
- D-PETS-01 | Pets | Pets: first screen (pet switcher, pet header, section tabs) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-01 | Pets | Pets: first screen (pet switcher, pet header, section tabs) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-02 | Pets | One pet, main page (opens on Passport), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-02 | Pets | One pet, main page (opens on Passport), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-03 | Pets | Health section (today: vaccines and records, vet-verify, Coming up, scan, care, weight, chip, find a vet), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-03 | Pets | Health section (today: vaccines and records, vet-verify, Coming up, scan, care, weight, chip, find a vet), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-04 | Pets | Docs section (empty state; today separate from Health), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-04 | Pets | Docs section (empty state; today separate from Health), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-05 | Pets | Lost section (no live report), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-05 | Pets | Lost section (no live report), full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-06 | Pets | About section, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-06 | Pets | About section, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-07 | Pets | Passport & ID section, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-07 | Pets | Passport & ID section, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-08 | Pets | Passport & ID: Edit details panel open (no emergency contact field shown) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-08 | Pets | Passport & ID: Edit details panel open (no emergency contact field shown) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-09 | Pets | Sharing today: Share records sheet open (from the pet header) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-09 | Pets | Sharing today: Share records sheet open (from the pet header) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-10 | Pets | Sharing today: Care card for sitters panel (bottom of Passport tab) | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-10 | Pets | Sharing today: Care card for sitters panel (bottom of Passport tab) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-11 | Pets | QR tag sheet page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-11 | Pets | QR tag sheet page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-12 | Pets | Print passport page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-12 | Pets | Print passport page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-13 | Pets | Lost flyer maker | Member with pet data (comped test account, 1 dog, rabies expired)
- M-PETS-13 | Pets | Lost flyer maker | Member with pet data (comped test account, 1 dog, rabies expired)
- D-PETS-14 | Pets | Pets for a customer with no membership | Signed-in customer with no membership (test account, 1 dog, no trips)
- M-PETS-14 | Pets | Pets for a customer with no membership | Signed-in customer with no membership (test account, 1 dog, no trips)
- D-PETS-15 | Pets | Public QR page a finder sees | Signed out
- M-PETS-15 | Pets | Public QR page a finder sees | Signed out
- D-PETS-E2E-09 | Pets | Public QR page while the QA lost report was live (E2E test) | Signed-out finder
- D-PETS-E2E-10 | Pets | Lost tab with the QA report live: finder messages now visible, Turn off confirmation (E2E test) | Comped member, QA lost report live (first screen only)
- D-PETS-E2E-11 | Pets | Add another pet: last step for a signed-in member (E2E test) | Comped member, adding 2nd pet (first screen only)
- D-PETS-E2E-12 | Pets | Second pet created: confirmation screen (E2E test) | Comped member, 2 pets (first screen only)
- D-PETS-E2E-14 | Pets | Remove pet: in-page confirmation (E2E test) | Comped member, 2 pets (first screen only)
- D-ACCT-01 | Account | Account, full page: current order of sections | Member with pet data (comped test account, 1 dog, rabies expired)
- M-ACCT-01 | Account | Account, full page: current order of sections | Member with pet data (comped test account, 1 dog, rabies expired)
- D-ACCT-02 | Account | Account, first screen only | Member with pet data (comped test account, 1 dog, rabies expired)
- M-ACCT-02 | Account | Account, first screen only | Member with pet data (comped test account, 1 dog, rabies expired)
- D-ACCT-03 | Account | Account for a customer with no membership | Signed-in customer with no membership (test account, 1 dog, no trips)
- M-ACCT-03 | Account | Account for a customer with no membership | Signed-in customer with no membership (test account, 1 dog, no trips)
- D-TRIPS-01 | Trips | My Trips overview, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- M-TRIPS-01 | Trips | My Trips overview, full page | Member with pet data (comped test account, 1 dog, rabies expired)
- D-TRIPS-02 | Trips | My Trips, first screen | Member with pet data (comped test account, 1 dog, rabies expired)
- M-TRIPS-02 | Trips | My Trips, first screen | Member with pet data (comped test account, 1 dog, rabies expired)
- D-TRIPS-03 | Trips | One trip: all steps view | Member with pet data (comped test account, 1 dog, rabies expired)
- M-TRIPS-03 | Trips | One trip: all steps view | Member with pet data (comped test account, 1 dog, rabies expired)
- D-TRIPS-04 | Trips | My Trips empty state | Signed-in customer with no membership (test account, 1 dog, no trips)
- M-TRIPS-04 | Trips | My Trips empty state | Signed-in customer with no membership (test account, 1 dog, no trips)
- D-TRIPS-05 | Trips | Travel Pass explanation page (public page, read-only reference; not in Vault scope to change) | Signed out
- M-TRIPS-05 | Trips | Travel Pass explanation page (public page, read-only reference; not in Vault scope to change) | Signed out
- D-NAV-01 | Navigation | Desktop: site header (My Trips, My Pets, Passport) plus the in-page tabs (Home, My Trips, My Pets, Account): two navs | Member with pet data (comped test account, 1 dog, rabies expired)
- M-NAV-01 | Navigation | Mobile: bottom nav (Home, Travel, Passport, Health, More) and header | Member with pet data (comped test account, 1 dog, rabies expired)
- M-NAV-02 | Navigation | Mobile: header menu open (a second nav on top of the bottom nav) | Member with pet data (comped test account, 1 dog, rabies expired)
- D-NAV-03 | Navigation | Nested scrolling: page scrolled halfway inside the inner box (main.ppg-account-scroll); header stays, inner scrollbar | Member with pet data (comped test account, 1 dog, rabies expired)
- M-NAV-03 | Navigation | Nested scrolling: page scrolled halfway inside the inner box (main.ppg-account-scroll); header stays, inner scrollbar | Member with pet data (comped test account, 1 dog, rabies expired)
- M-NAV-04 | Navigation | Mobile: bottom nav "More" goes to the Account/billing tab | Member with pet data (comped test account, 1 dog, rabies expired)
- D-OUT-01 | Signed-out and paywall | Pet Vault sales page: price and Travel Pass line | Signed out
- M-OUT-01 | Signed-out and paywall | Pet Vault sales page: price and Travel Pass line | Signed out
- D-OUT-02 | Signed-out and paywall | Keep-your-passport paywall (new customer, before checkout) | New customer (6dpq5mtb+vault1210), unpaid
- M-OUT-02 | Signed-out and paywall | Keep-your-passport paywall (new customer, before checkout) | New customer (6dpq5mtb+vault1210), unpaid
- MK-HOME-D | Home: one Today card, adaptive first-run checklist, pet cards, quick actions (wireframe proposal, not built)
- MK-HOME-M | Home: one Today card, adaptive first-run checklist, pet cards, quick actions (wireframe proposal, not built)
- MK-PETS-D | Pets list (wireframe proposal, not built)
- MK-PETS-M | Pets list (wireframe proposal, not built)
- MK-PET-ID-D | One pet: Passport & ID section (wireframe proposal, not built)
- MK-PET-ID-M | One pet: Passport & ID section (wireframe proposal, not built)
- MK-PET-HEALTH-D | One pet: Health & Records section (Documents moved in) (wireframe proposal, not built) (updated in v2)
- MK-PET-HEALTH-M | One pet: Health & Records section (Documents moved in) (wireframe proposal, not built) (updated in v2)
- MK-PET-SHARE-D | One pet: Sharing section (wireframe proposal, not built)
- MK-PET-SHARE-M | One pet: Sharing section (wireframe proposal, not built)
- MK-PET-LOST-D | One pet: If Lost section (finder messages always visible) (wireframe proposal, not built)
- MK-PET-LOST-M | One pet: If Lost section (finder messages always visible) (wireframe proposal, not built)
- MK-PET-ABOUT-D | One pet: About section (wireframe proposal, not built) (updated in v2)
- MK-PET-ABOUT-M | One pet: About section (wireframe proposal, not built) (updated in v2)
- MK-ACCT-D | Account with Membership first (wireframe proposal, not built)
- MK-ACCT-M | Account with Membership first (wireframe proposal, not built)
- MK-TRIPS-D | Trips with the approved Travel Pass line (wireframe proposal, not built)
- MK-TRIPS-M | Trips with the approved Travel Pass line (wireframe proposal, not built)

14. FIRST TASK FOR CLAUDE, ONCE NIMA AUTHORIZES IMPLEMENTATION
This plan's approval is not authorization. Wait for Nima's explicit approval of each stage.
1. The stage order is fixed, so first close Stage 1 on stage1-money (7b515df). Fix FAIL 12a: use the card's dot flag in the trip_step_marks_prep trigger and in prepFound instead of the ^DOT title match. Show Nima the SQL first (D15), and get his answer on the D15 flag (trip_step_marks_prep and trips_guard_paid were applied without being listed). Then Sisqo retests on the preview (preview access needed) and Nima approves the merge.
2. Then Stage 2 (bugs 9–13, 55), plan first.
3. The first Pet Vault handoff is the Stage 3 plan, and it contains only Phase A (A1–A15): post a dated plan in HANDOFF.md mapping each item to its bugs and tests, list every SQL statement for Nima (D15), end with 'Ready for review.', and stop. Nothing from Phases C, D, E, F or U goes into it.
