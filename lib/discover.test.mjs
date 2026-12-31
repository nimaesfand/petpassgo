// Pure-function tests for the founding offer (F-7). No network, no packages, no database. lib/discover.js has no imports.
// Some cases read source files as TEXT (never execute them) to keep removed claims from coming back.
// Run in the sealed runner:  node --test lib/discover.test.mjs
// NOT covered here (UNRUN until a browser/React gate is approved): the dashboard hook's timers and visibilitychange handler,
// the rendered business page, and the /api/business-offer route executing inside Next.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PLANS, plansFor, plansWithOffer, offerSnapshot, foundingOfferOpen, pacificDate, offerCloseInstant, msUntilOfferCloses,
  nextOfferCheckDelay, OFFER_POLL_MS, FOUNDING_OFFER_LAST_DAY, FOUNDING_OFFER_NOTE, FOUNDING_PRICE,
} from "./discover.js";

const at = (iso) => new Date(iso);
const src = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const featured = (list) => list.find((p) => p.id === "featured");

// ── The eight original cases (adapted to the $99-beside-$149 layout) ───────────────────────────────────────────────
test("1. the offer is open through the end of March 31, 2027 Pacific, and closed from 00:00 on April 1 Pacific", () => {
  assert.equal(FOUNDING_OFFER_LAST_DAY, "2027-03-31");
  assert.equal(foundingOfferOpen(at("2027-04-01T06:59:59Z")), true, "23:59:59 PDT on March 31");
  assert.equal(foundingOfferOpen(at("2027-04-01T07:00:00Z")), false, "00:00:00 PDT on April 1");
  assert.equal(foundingOfferOpen(at("2027-04-01T00:00:00Z")), true, "UTC date is already April 1; Pacific date is still March 31");
  assert.equal(foundingOfferOpen(at("2027-04-02T12:00:00Z")), false);
});

test("2. the offer is open on December 31, 2026 and on ordinary days before the cutoff", () => {
  assert.equal(foundingOfferOpen(at("2026-12-31T08:00:00Z")), true);
  assert.equal(foundingOfferOpen(at("2027-01-15T20:00:00Z")), true);
});

test("3. pacificDate prints the Pacific calendar date as YYYY-MM-DD", () => {
  assert.equal(pacificDate(at("2027-04-01T06:59:59Z")), "2027-03-31");
  assert.equal(pacificDate(at("2027-04-01T07:00:00Z")), "2027-04-01");
  assert.match(pacificDate(at("2027-01-05T12:00:00Z")), /^\d{4}-\d{2}-\d{2}$/);
});

test("4. while open: Featured shows $99 with the $149 standard price beside it, and the note spells out date and time zone", () => {
  const f = featured(plansFor(at("2027-02-01T12:00:00Z")));
  assert.equal(f.price, FOUNDING_PRICE); assert.equal(f.price, "$99");
  assert.equal(f.standard, "$149");
  assert.equal(f.note, FOUNDING_OFFER_NOTE);
  assert.match(f.note, /March 31, 2027 \(Pacific Time\)/);
  assert.match(f.note, /\$99\/mo/);
});

test("5. after close: no founding wording anywhere, the standard price stands alone, other plans unchanged", () => {
  const list = plansFor(at("2027-04-01T07:00:00Z"));
  const f = featured(list);
  assert.equal(f.price, "$149"); assert.equal(f.note, ""); assert.equal("standard" in f, false);
  assert.doesNotMatch(JSON.stringify(list), /founding|\$99/i);
  assert.deepEqual(list.find((p) => p.id === "free"), PLANS.find((p) => p.id === "free"));
  assert.deepEqual(list.find((p) => p.id === "premium"), PLANS.find((p) => p.id === "premium"));
});

test("6. base prices are unchanged: Free $0, Featured $149 (founding $99), Premium $249", () => {
  assert.deepEqual(PLANS.map((p) => [p.id, p.price]), [["free", "$0"], ["featured", "$149"], ["premium", "$249"]]);
  assert.equal(plansFor(at("2027-02-01T12:00:00Z")).find((p) => p.id === "premium").price, "$249");
});

test("7. advertised benefits: unbuilt claims are gone from every plan", () => {
  const all = JSON.stringify([PLANS, plansWithOffer(true), plansWithOffer(false)]);
  for (const re of [/member offer/i, /competitor/i, /Book, Call and Directions/i, /top of your category/i, /limited spots/i, /travel pass/i, /pet vault/i, /exclusive/i, /guarantee/i])
    assert.doesNotMatch(all, re, String(re));
});

test("8. no banned wording and no guarantee language in any plan text", () => {
  assert.doesNotMatch(JSON.stringify([PLANS, plansWithOffer(true)]), /\b(official|certified|registered|approved|guarantee[sd]?|exclusive|coming soon)\b/i);
});

// ── Added regressions ────────────────────────────────────────────────────────────────────────────────────────────
test("9. every plan bullet is something the code actually does (Premium and Featured, bullet by bullet)", () => {
  assert.deepEqual(PLANS.find((p) => p.id === "featured").points, ["Everything in Free", "Shown ahead of free listings in Discover, labeled Featured and Sponsored"]);
  assert.deepEqual(PLANS.find((p) => p.id === "premium").points, ["Everything in Featured", "Premium partner badge"]);
  const card = src("../components/discover/BusinessCard.js");
  assert.match(card, /Premium partner/, "the Premium badge exists");
  assert.match(card, /Sponsored/, "sponsored labeling exists");
  const rank = src("./discover.js").match(/export function rankBusinesses[\s\S]*?\n}/)[0];
  assert.match(rank, /premium: 0, featured: 1, free: 2/, "paid listings sort ahead of free ones");
});

test("10. the close instant is exactly 2027-04-01T07:00:00Z and the open/closed flip happens on it", () => {
  const t = offerCloseInstant();
  assert.equal(new Date(t).toISOString(), "2027-04-01T07:00:00.000Z");
  assert.equal(foundingOfferOpen(new Date(t - 1)), true);
  assert.equal(foundingOfferOpen(new Date(t)), false);
});

test("11. msUntilOfferCloses counts down to the close, and is null once closed", () => {
  const t = offerCloseInstant();
  assert.equal(msUntilOfferCloses(new Date(t - 90_000)), 90_000);
  assert.equal(msUntilOfferCloses(new Date(t)), null);
  assert.equal(msUntilOfferCloses(new Date(t + 86_400_000)), null);
});

test("12. a dashboard left open across the cutoff asks again in time: polls at most every 5 minutes and sooner near the close", () => {
  assert.equal(nextOfferCheckDelay(null), OFFER_POLL_MS);
  assert.equal(nextOfferCheckDelay(Number.NaN), OFFER_POLL_MS);
  assert.equal(nextOfferCheckDelay(-5), OFFER_POLL_MS);
  assert.equal(nextOfferCheckDelay(30 * 86_400_000), OFFER_POLL_MS);
  assert.equal(nextOfferCheckDelay(90_000), 91_000, "re-checks 1 second after the close");
  assert.equal(nextOfferCheckDelay(0), 1000, "never a zero-delay loop");
  // Walk a simulated session that starts 11 minutes before the close and only ever acts on server answers.
  const close = offerCloseInstant(); let now = close - 11 * 60_000; const seen = [];
  for (let i = 0; i < 6; i++) {
    const server = offerSnapshot(new Date(now));
    seen.push([new Date(now).toISOString().slice(11, 19), server.open]);
    if (!server.open) break;
    now += nextOfferCheckDelay(server.msUntilClose);
  }
  assert.equal(seen.at(-1)[1], false, "the session reaches a 'closed' answer by itself");
  assert.ok(now - close <= 1000, `and does so within one second of the close (was ${now - close} ms)`);
});

test("13. one snapshot: the open flag, the countdown and the plans always agree", () => {
  for (const iso of ["2026-12-31T08:00:00Z", "2027-04-01T06:59:59Z", "2027-04-01T07:00:00Z", "2027-06-01T00:00:00Z"]) {
    const s = offerSnapshot(at(iso));
    assert.equal(s.open, foundingOfferOpen(at(iso)));
    assert.equal(featured(s.plans).price, s.open ? "$99" : "$149", iso);
    assert.equal(s.msUntilClose === null, !s.open, iso);
  }
});

test("14. plansWithOffer only treats a real true as open (an unknown or failed answer never advertises the rate)", () => {
  for (const v of [false, null, undefined, "true", 1]) assert.equal(featured(plansWithOffer(v)).price, "$149", String(v));
  assert.equal(featured(plansWithOffer(true)).price, "$99");
});

test("15. the dashboard decides the offer through the server, not the device clock", () => {
  const d = src("../app/business/dashboard/page.js");
  assert.match(d, /useOfferOpen\(\)/);
  assert.match(src("../components/discover/OfferSwitch.js"), /fetch\("\/api\/business-offer", \{ cache: "no-store", signal \}\)/);
  assert.doesNotMatch(d, /foundingOfferOpen|plansFor\(|new Date\(\)/, "no device-clock decision about the offer");
  assert.match(d, /Stand out in Discover\./);
  assert.doesNotMatch(d, /top of your category/i);
  const r = src("../app/api/business-offer/route.js");
  assert.match(r, /force-dynamic/); assert.match(r, /no-store/);
});

test("16. the public business page takes ONE snapshot per render and no longer carries the removed claims", () => {
  const b = src("../app/business/page.js");
  assert.equal((b.match(/offerSnapshot\(/g) || []).length, 1);
  assert.doesNotMatch(b, /plansFor\(|foundingOfferOpen\(/, "everything reads the single snapshot");
  assert.match(b, /force-dynamic/);
  for (const re of [/Premium spots are limited/i, /limited spots/i, /moment they need you/i, /planning a trip to your city/i, /planning trips/i, /Inside Travel Passes/i, /Pet Vault care tips/i, /member offer/i])
    assert.doesNotMatch(b, re, String(re));
  assert.match(b, /Standard price/, "the $149 standard price is shown beside the $99 rate");
});
