# Working on PetPassGo

Read this every session before doing anything else.

## Start of every session
1. `git pull` on `main`, then read `HANDOFF.md` at the repo root from top to bottom. Start with its "Current handoff: START HERE" section. The Pet Vault plan is `docs/pet-vault-blueprint-2026-12-10.md`. If that section isn't on `main` yet, it is on branch `docs/pet-vault-handoff-2026-12-10` (open PR).
2. Look for: Sisqo's reviews of my plans, Sisqo's test results, Nima's decisions, and open questions.
3. Fix or answer anything Sisqo flagged before starting new work. If I disagree with Sisqo, I explain why in HANDOFF.md. Nima decides.

## The process, every time
1. **Plan first.** Before building anything, add a dated plan at the top of "Claude updates" in HANDOFF.md: what I want to change, why, and which pages it touches. End it with `Ready for review.` Then stop. Don't build yet.
2. **Sisqo reviews** the plan (opinion, pushback, ideas). **Nima makes the final decision.**
3. **Build only after Nima approves.**
4. **After building**, add an entry at the top of "Claude updates" with what changed and exactly what to test (pages, steps, what should happen). End it with `Ready for testing.` Sisqo tests the live site and writes results in HANDOFF.md.

## Phase 1 stage gates (Nima, Dec 2 and Dec 10)
- The approved spec is f16b322 (`docs/phase-1-joint-spec-2026-12-01.txt`). Work goes one stage at a time, in order: Stage 0 to 7, then Phase F (visual), only after Stage 7 passes and Nima signs off Phase 1.
- Each stage: a dated plan ending `Ready for review.` → Sisqo reviews → Nima explicitly approves that stage → build on a branch and preview → Sisqo retests the stage's numbered tests → Nima signs off → merge. Don't start the next stage early, and keep every numbered test.
- Approving a plan, a blueprint or a direction is not approval to build. Wait for Nima's explicit go for the stage.
- Don't describe anything as working unless it was verified.

## Database changes (D15)
- Every SQL statement, grant, policy change and migration is posted in HANDOFF.md, and Nima approves it before it runs. That includes extra statements bundled into an approved migration.
- Never write to the database to fake a test state. Membership states come from Stripe test mode on a preview.

## Small-fix lane (approved by Nima)
Wording fixes, broken links and clear bugs can go straight in without a plan. Still log each one under "Claude updates" with what to check. Anything new, any pricing change, or anything that changes what a customer sees or pays goes through the full plan process.

## Frozen pages and the Later list (Nima, Nov 30)
Once Nima approves a page, it is frozen. On a frozen page, Sisqo's check is pass or fail against what was agreed. New ideas from anyone go on the "Later" list at the bottom of HANDOFF.md. I build nothing from Sisqo's notes or the Later list until Nima says yes to that item. The only exception is a clear bug or a line that promises something the site doesn't do: I raise it with Nima first. Frozen: the homepage, /service-dog-passport, /esa-passport and /pet-passport (Nov 30).

## Check claims, both ways
Anything Sisqo reports (or I claim) gets checked before acting on it. If I can't reproduce what Sisqo found, I say what I tried in HANDOFF.md. Nima makes the final call.

## HANDOFF.md rules
- Only add to it. Never delete or rewrite Sisqo's entries.
- Newest entries go at the top of each section. Date every entry.
- Plain wording, no fluff.

## Standing rules for the site
- Never call a pet, the passport or anything we sell "official", "certified", "registered" or "approved". The DOT form may be described as the government's form.
- The passport may look like a real passport (ISSUED stamp, passport number). The "not a real passport" note lives only in the FAQ and terms.
- Service dog / PSD seal is blue. ESA seal is red and says it flies as a pet.
- Benny, Milo and Luna (renamed from Cleo, Nov 25) are our characters: never shown as real customers, never in reviews or testimonials. Sample passports are marked SAMPLE. No "AI character" captions on the site (Nima, Nov 25). No fake testimonials. Don't name competitors negatively.
- Pet Vault is $6.99/month, monthly only. Travel Pass is $14.99 and always comes with Pet Vault (first trip $21.98). The standalone $29.99 pass is retired (Nima, Nov 23): never show $29.99 to customers.
- Nothing is free (Nima, Nov 25). Never say "free" to pet owners. Only exceptions: the My pet page line about checking a small pet's cabin trip, and the name "Free Trip Assessment" for the public trip checker (Nima, Dec 2). The service dog line "flies with you, free" is a fact about airlines and stays. Business listings for businesses and vets stay free. Simple trips (small pet in the cabin, inside the U.S.): the step-by-step checklist comes with Pet Vault, no Travel Pass. Harder trips need a Travel Pass. Everything needs an account, and accounts start with Pet Vault (Nima, Nov 25). Lost flyer reward: whatever the owner types, nothing by default.
- Pet Vault starts with making the passport, then paying to keep it. No 7-day hold: they keep it then and there, or start over (Nima, Nov 25).
- No "coming soon" anywhere. Hide a feature until it works.
- Trip-check buttons say "Check your trip".
- "Confirmed by your vet" only on records a vet actually confirmed (D12). Never "Vet Verified", "Gate Ready" or "Bring Me Home tag". No Wallet hints. Connect My Vet and vets near arrival stay hidden.
- Never mention USDR anywhere on the site.
- Airport help is AI only. Nima can't personally message customers.
- I never enter passwords, keys or tokens. Nima adds secrets in Vercel himself.
- Nima approves purchases, ad spend and every SQL change or migration before it runs (D15).
- Keep admin@petpassgo.com private.
- Stripe is live: never complete a real payment while testing.
