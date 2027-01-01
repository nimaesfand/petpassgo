// Who may pay for Pet Vault, which subscription decides access, and which payment pages are reused or closed.
import test from "node:test";
import assert from "node:assert/strict";
import { bestSubscription, chargingSubscriptions, earlierPages, mapStatus, refundLine, rowIsActive, vaultState } from "./billingRules.js";

const NOW = Date.parse("2027-01-04T20:00:00Z"), row = (status, end) => ({ status, current_period_end: end }), s = (id, status, end = 100, created = 1) => ({ id, status, current_period_end: end, created });
test("only a person with no Pet Vault at all may start one", () => {
  const one = (r, subs) => vaultState(r, subs, NOW);
  assert.equal(one(null, []), "none"); assert.equal(one(row("canceled", "2026-12-01T00:00:00Z"), [s("a", "canceled")]), "none");
  assert.equal(one(row("active", null), []), "member"); assert.equal(one(row("active", "2027-01-20T00:00:00Z"), []), "member");
  assert.equal(one(null, [s("a", "active")]), "member"); assert.equal(one(row("active", "2027-01-03T00:00:00Z"), [s("a", "active")]), "member");
  for (const x of ["past_due", "unpaid"]) assert.equal(one(row("past_due", null), [s("a", x)]), "past_due");
  assert.equal(one(null, [s("a", "incomplete")]), "pending"); assert.equal(one(null, [s("a", "incomplete_expired")]), "none");
});
test("the record's end date counts to the second", () => { assert.equal(rowIsActive(row("active", "2027-01-04T20:00:01Z"), NOW), true); assert.equal(rowIsActive(row("active", "2027-01-04T20:00:00Z"), NOW), false); assert.equal(rowIsActive(row("past_due", null), NOW), false); assert.equal(rowIsActive(null, NOW), false); });
test("a paid subscription beats a failed one, which beats an ended one, in any order", () => {
  const all = [s("old", "canceled", 900), s("late", "past_due", 800), s("new", "active", 100), s("half", "incomplete", 999)];
  for (let i = 0; i < all.length; i++) assert.equal(bestSubscription([...all.slice(i), ...all.slice(0, i)]).id, "new");
  assert.equal(bestSubscription(all.slice(0, 2)).id, "late"); assert.equal(bestSubscription([all[3]]), null); assert.equal(bestSubscription([]), null);
  assert.equal(bestSubscription([s("a", "active", 100), s("b", "active", 200)]).id, "b"); assert.equal(chargingSubscriptions(all).length, 2);
});
test("every Stripe status has one meaning here", () => assert.deepEqual(["active", "trialing", "past_due", "unpaid", "canceled", "incomplete_expired", "incomplete", "paused", "new_word"].map(mapStatus), ["active", "active", "past_due", "past_due", "canceled", "canceled", null, null, null]));
test("payment pages: the same purchase is reused, another is closed, a finished trip stops, other people's guest pages are left alone", () => {
  const p = (id, o = {}) => ({ id, url: `u/${id}`, status: "open", payment_status: "unpaid", mode: "subscription", created: 5, metadata: { plan: "membership", trip_id: "" }, ...o });
  let r = earlierPages([p("b", { created: 6 }), p("a")], { plan: "membership" }); assert.equal(r.reuse.id, "a"); assert.deepEqual(r.close, ["b"]);
  r = earlierPages([p("b"), p("a")], { plan: "membership" }); assert.equal(r.reuse.id, "a", "same second: the same one for everybody");
  r = earlierPages([p("j", { metadata: { plan: "join", trip_id: "t1" } })], { plan: "membership" }); assert.equal(r.reuse, null); assert.deepEqual(r.close, ["j"]);
  r = earlierPages([p("g", { metadata: { plan: "membership", guest_checkout_id: "g1" } })], { plan: "membership" }); assert.deepEqual([r.reuse, r.close], [null, []]);
  const trip = (id, t, o) => p(id, { mode: "payment", metadata: { plan: "member_pass", trip_id: t }, ...o });
  r = earlierPages([trip("x", "t1", { status: "complete", url: null }), trip("y", "t2")], { plan: "member_pass", tripId: "t1" }); assert.equal(r.tripDone, true); assert.deepEqual(r.close, []);
  r = earlierPages([p("w", { status: "complete", url: null })], { plan: "membership" }); assert.equal(r.vaultPending, true); assert.equal(earlierPages([p("w", { status: "complete", payment_status: "paid", url: null })], { plan: "membership" }).vaultPending, false);
  assert.equal(earlierPages([p("w", { status: "complete", url: null })], { plan: "member_pass", tripId: "t9" }).vaultPending, false);
});
test("a refund notice says how much, and whether it was all of it", () => { assert.equal(refundLine({ amount: 699, amount_refunded: 300, currency: "usd" }), "Partial refund: $3.00 USD of $6.99 USD."); assert.equal(refundLine({ amount: 699, amount_refunded: 699, currency: "usd" }), "Full refund: $6.99 USD."); });
