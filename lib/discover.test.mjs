// UNRUN. Pure-function tests for the founding-offer definition (F-7). No network, no packages. lib/discover.js has no imports.
// Run with:  node --test lib/discover.test.mjs   (inside the sealed Tier 1 runner once this file is approved for a run)
import test from "node:test";
import assert from "node:assert/strict";
import { PLANS, plansFor, foundingOfferOpen, pacificDate, FOUNDING_OFFER_LAST_DAY, FOUNDING_OFFER_NOTE } from "./discover.js";

const at = (iso) => new Date(iso);

test("the offer is open through the end of March 31, 2027 Pacific, and closed from 00:00 on April 1 Pacific", () => {
  assert.equal(FOUNDING_OFFER_LAST_DAY, "2027-03-31");
  assert.equal(foundingOfferOpen(at("2027-04-01T06:59:59Z")), true, "23:59:59 PDT on March 31");
  assert.equal(foundingOfferOpen(at("2027-04-01T07:00:00Z")), false, "00:00:00 PDT on April 1");
  assert.equal(foundingOfferOpen(at("2027-04-01T00:00:00Z")), true, "UTC date is already April 1; Pacific date is still March 31");
  assert.equal(foundingOfferOpen(at("2027-04-02T12:00:00Z")), false);
});

test("the offer is open on December 31, 2026 and on ordinary days before the cutoff", () => {
  assert.equal(foundingOfferOpen(at("2026-12-31T08:00:00Z")), true);
  assert.equal(foundingOfferOpen(at("2027-01-15T20:00:00Z")), true);
});

test("pacificDate prints the Pacific calendar date as YYYY-MM-DD", () => {
  assert.equal(pacificDate(at("2027-04-01T06:59:59Z")), "2027-03-31");
  assert.equal(pacificDate(at("2027-04-01T07:00:00Z")), "2027-04-01");
  assert.match(pacificDate(at("2027-01-05T12:00:00Z")), /^\d{4}-\d{2}-\d{2}$/);
});

test("while open: Featured carries the founding note, with date and time zone spelled out", () => {
  const f = plansFor(at("2027-02-01T12:00:00Z")).find((p) => p.id === "featured");
  assert.equal(f.note, FOUNDING_OFFER_NOTE);
  assert.match(f.note, /March 31, 2027 \(Pacific Time\)/);
  assert.match(f.note, /\$99\/mo/);
  assert.equal(f.price, "$149");
});

test("after close: no founding wording anywhere, the standard price stands alone, other plans unchanged", () => {
  const list = plansFor(at("2027-04-01T07:00:00Z"));
  const f = list.find((p) => p.id === "featured");
  assert.equal(f.note, "");
  assert.equal(f.price, "$149");
  assert.doesNotMatch(JSON.stringify(list), /founding|\$99/i);
  assert.deepEqual(list.find((p) => p.id === "free"), PLANS.find((p) => p.id === "free"));
  assert.deepEqual(list.find((p) => p.id === "premium"), PLANS.find((p) => p.id === "premium"));
});

test("prices are unchanged: Basic free, Featured $149 (founding $99), Premium $249", () => {
  assert.deepEqual(PLANS.map((p) => [p.id, p.price]), [["free", "$0"], ["featured", "$149"], ["premium", "$249"]]);
});

test("advertised benefits: the unbuilt member offer and the unimplemented claims are gone", () => {
  const all = JSON.stringify(PLANS);
  assert.doesNotMatch(all, /member offer/i);
  assert.doesNotMatch(all, /competitor/i);
  assert.doesNotMatch(all, /Book, Call and Directions/i);
  assert.doesNotMatch(all, /top of your category/i);
});

test("no banned wording and no guarantee language in any plan text", () => {
  assert.doesNotMatch(JSON.stringify(PLANS), /\b(official|certified|registered|approved|guarantee[sd]?|exclusive|coming soon)\b/i);
});
