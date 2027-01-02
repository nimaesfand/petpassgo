// What a person has paid for, from payments that succeeded. Made-up invoices. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { coversPass, membershipFrom, refundedInFull, refundedMonth, vaultEnd } from "./paidThrough.js";

const DAY = 864e5, NOW = Date.parse("2027-02-10T12:00:00Z"), sec = (d) => Math.floor((NOW + d * DAY) / 1000);
const line = (end, o = {}) => ({ type: "subscription", amount: 699, price: { recurring: {} }, period: { start: sec(end - 30), end: sec(end) }, ...o }), pass = { type: "invoiceitem", amount: 1499, price: { recurring: null }, period: { end: sec(999) } };
const inv = (end, o = {}) => ({ status: "paid", billing_reason: "subscription_cycle", created: sec(end - 30), attempt_count: 1, charge: { amount: 699 }, amount_paid: 699, back: 0, lines: { data: [line(end)] }, ...o });
const sub = (id, status = "active", o = {}) => ({ id, status, created: 1, current_period_end: sec(300), customer: "c", ...o });
const ask = (facts, row = { status: "active", current_period_end: new Date(NOW).toISOString(), stripe_subscription_id: facts[0]?.sub.id }, skip) => membershipFrom({ facts, row, skip, now: NOW });
const day = (d) => Math.round((d.end - NOW) / DAY);

test("the end comes from the paid month, never from the subscription's own period", () => { const d = ask([{ sub: sub("a"), invoices: [inv(5)] }]); assert.deepEqual([d.status, day(d)], ["active", 5]); });
test("a Travel Pass on the same invoice adds no time; a credit line doesn't either", () => { assert.equal(vaultEnd({ lines: { data: [line(5), pass, line(90, { amount: -100 })] } }), sec(5) * 1000); assert.equal(coversPass({ lines: { data: [line(5), pass] } }), true); assert.equal(coversPass({ lines: { data: [line(5)] } }), false); });
test("unpaid, voided and fully refunded months count for nothing; a partly refunded one still counts", () => { for (const o of [{ status: "open" }, { status: "void" }, { back: 699 }]) assert.notEqual(ask([{ sub: sub("a", "past_due"), invoices: [inv(-1), inv(29, o)] }]).status, "active", JSON.stringify(o)); assert.equal(ask([{ sub: sub("a"), invoices: [inv(29, { back: 300 })] }]).status, "active"); });
test("a canceled subscription keeps the time that was paid for", () => { assert.deepEqual([ask([{ sub: sub("a", "canceled"), invoices: [inv(9)] }]).status, ask([{ sub: sub("a", "canceled"), invoices: [inv(-1)] }]).status], ["active", "canceled"]); });
test("the best paid one wins, whatever the order; a duplicate that was given back doesn't count", () => { const a = { sub: sub("a", "canceled"), invoices: [inv(3)] }, b = { sub: sub("b"), invoices: [inv(20)] }; for (const f of [[a, b], [b, a]]) assert.equal(ask(f).sub.id, "b"); assert.equal(ask([a, b], undefined, new Set(["b"])).sub.id, "a"); });
test("only paid time is open: nothing is added while a renewal is on its way, and it isn't called a failed card before it was tried", () => {
  const next = (o = {}) => inv(30, { status: "draft", attempt_count: 0, created: sec(0), ...o }), f = (i, st) => ask([{ sub: sub("a", st), invoices: [inv(-0.02), ...(i ? [i] : [])] }]);
  for (const d of [f(next()), f(next({ status: "open" })), f(null)]) { assert.equal(d.status, "active"); assert.ok(d.end <= NOW, "no time after the paid month"); }
  assert.equal(f(next({ status: "open", attempt_count: 1 })).status, "past_due"); assert.equal(f(next({ status: "uncollectible" })).status, "past_due"); assert.equal(f(next(), "past_due").status, "past_due");
});
test("a refund on its way, or one the bank sent back, returns nothing", () => { assert.equal(refundedInFull(inv(5, { charge: { amount: 699, refunded: true, amount_refunded: 699 }, back: 0 })), false); assert.equal(refundedInFull(inv(5, { back: 699 })), true); assert.equal(refundedInFull(inv(5, { charge: null })), false); });
test("which month a refund was for", () => {
  const charge = { amount: 699 }, a = inv(20, { id: "a" }), f = (invoice, all = [invoice], o = {}) => refundedMonth({ invoice, all, at: NOW, charge, ...o });
  assert.equal(f(a), "current"); assert.equal(f(inv(-1, { id: "x" }), [inv(-1, { id: "x" }), inv(29, { id: "y", status: "open" })]), "older", "the next one is unpaid, and that changes nothing");
  assert.equal(f(a, [a, inv(20, { id: "b" })]), "covered", "the same month, paid twice"); assert.equal(f(a, [a, inv(50, { id: "b" })]), "covered"); assert.equal(f(a, [a, inv(20, { id: "b", back: 699 })]), "current", "both went back");
  for (const [o, x] of [[{ amount_paid: 300 }], [{ status: "open" }], [{ lines: { data: [] } }], [{ lines: { data: [line(20), line(50)] } }], [{ lines: { data: [line(60, { period: { start: sec(30), end: sec(60) } })] } }]]) assert.equal(f({ ...a, ...o }), "unclear", JSON.stringify(o));
  assert.equal(f({ ...a, amount_paid: 2198, lines: { data: [line(20), pass] } }, undefined, { charge: { amount: 2198 } }), "current");
  assert.equal(f(inv(-1, { id: "x" }), undefined, { at: NOW - 3 * DAY }), "current", "judged by the day it was refunded, not by the day we look");
});
test("running at Stripe with no payment to show: not known, so nothing is decided", () => assert.throws(() => ask([{ sub: sub("a"), invoices: [] }]), /no payment proof/));
test("an older month was refunded and the next one failed: it is owing, not ended", () => assert.equal(ask([{ sub: sub("a", "past_due"), invoices: [inv(-1, { back: 699 }), inv(29, { status: "open" })] }]).status, "past_due"));
test("running, but its only month was refunded: closed", () => assert.equal(ask([{ sub: sub("a"), invoices: [inv(20, { back: 699 })] }]).status, "canceled"));
test("time given by the team stays, whatever a subscription does", () => {
  const ended = [{ sub: sub("a", "canceled"), invoices: [inv(-1)] }], iso = (d) => new Date(NOW + d * DAY).toISOString();
  assert.deepEqual(ask(ended, { status: "active", current_period_end: null, stripe_subscription_id: null }), { keep: true }); assert.equal(day(ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: null })), 12); assert.equal(day(ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: "a", granted_until: iso(12) })), 12); const first = ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: null }); assert.equal(Math.round((first.gift - NOW) / DAY), 12, "written down as a gift, so the next look still knows");
  assert.deepEqual(ask(ended, { status: "active", current_period_end: null, stripe_subscription_id: "a", granted_until: "9999-12-31T00:00:00Z" }), { keep: true });
});
test("time that no payment explains stays, and is pointed out; a date Stripe knows is not a gift", () => {
  const iso = (d) => new Date(NOW + d * DAY).toISOString(), ended = [{ sub: sub("a", "canceled", { current_period_end: sec(25) }), invoices: [inv(-1)] }], row = (o) => ({ status: "active", stripe_subscription_id: "a", ...o });
  const odd = ask(ended, row({ current_period_end: iso(12) })); assert.deepEqual([odd.status, day(odd), odd.unexplained], ["active", 12, true]); assert.deepEqual(ask(ended, row({ current_period_end: null })), { keep: true, unexplained: true });
  assert.equal(ask(ended, row({ current_period_end: iso(25) })).status, "canceled", "the earlier version copied Stripe's own date: no gift"); assert.equal(ask([{ sub: sub("a", "canceled"), invoices: [inv(20, { back: 699 })] }], row({ current_period_end: iso(20) })).status, "canceled", "the refunded month's own date");
  assert.equal(ask([{ sub: sub("b"), invoices: [inv(5)] }], row({ current_period_end: iso(40), stripe_subscription_id: "gone" })).unexplained, true); assert.equal(ask([{ sub: sub("a"), invoices: [inv(50)] }], row({ current_period_end: iso(40) })).unexplained, undefined, "the payments reach further anyway");
});
test("no subscription anywhere: our record is left alone", () => assert.deepEqual(ask([]), { keep: true }));
