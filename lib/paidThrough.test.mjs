// What a person has paid for, from payments that succeeded. Made-up invoices. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { coversPass, membershipFrom, RENEWAL_PROCESSING_MS, vaultEnd } from "./paidThrough.js";

const DAY = 864e5, NOW = Date.parse("2027-02-10T12:00:00Z"), sec = (d) => Math.floor((NOW + d * DAY) / 1000);
const line = (end, o = {}) => ({ type: "subscription", amount: 699, price: { recurring: {} }, period: { end: sec(end) }, ...o }), pass = { type: "invoiceitem", amount: 1499, price: { recurring: null }, period: { end: sec(999) } };
const inv = (end, o = {}) => ({ status: "paid", billing_reason: "subscription_cycle", created: sec(end - 30), attempt_count: 1, charge: { refunded: false }, lines: { data: [line(end)] }, ...o });
const sub = (id, status = "active", o = {}) => ({ id, status, created: 1, current_period_end: sec(300), customer: "c", ...o });
const ask = (facts, row = { status: "active", current_period_end: new Date(NOW).toISOString(), stripe_subscription_id: facts[0]?.sub.id }, skip) => membershipFrom({ facts, row, skip, now: NOW });
const day = (d) => Math.round((d.end - NOW) / DAY);

test("the end comes from the paid month, never from the subscription's own period", () => { const d = ask([{ sub: sub("a"), invoices: [inv(5)] }]); assert.deepEqual([d.status, day(d)], ["active", 5]); });
test("a Travel Pass on the same invoice adds no time; a credit line doesn't either", () => { assert.equal(vaultEnd({ lines: { data: [line(5), pass, line(90, { amount: -100 })] } }), sec(5) * 1000); assert.equal(coversPass({ lines: { data: [line(5), pass] } }), true); assert.equal(coversPass({ lines: { data: [line(5)] } }), false); });
test("unpaid, voided and fully refunded months count for nothing; a partly refunded one still counts", () => { for (const o of [{ status: "open" }, { status: "void" }, { charge: { refunded: true } }]) assert.notEqual(ask([{ sub: sub("a", "past_due"), invoices: [inv(-1), inv(29, o)] }]).status, "active", JSON.stringify(o)); assert.equal(ask([{ sub: sub("a"), invoices: [inv(29, { charge: { refunded: false, amount_refunded: 300 } })] }]).status, "active"); });
test("a canceled subscription keeps the time that was paid for", () => { assert.deepEqual([ask([{ sub: sub("a", "canceled"), invoices: [inv(9)] }]).status, ask([{ sub: sub("a", "canceled"), invoices: [inv(-1)] }]).status], ["active", "canceled"]); });
test("the best paid one wins, whatever the order; a duplicate that was given back doesn't count", () => { const a = { sub: sub("a", "canceled"), invoices: [inv(3)] }, b = { sub: sub("b"), invoices: [inv(20)] }; for (const f of [[a, b], [b, a]]) assert.equal(ask(f).sub.id, "b"); assert.equal(ask([a, b], undefined, new Set(["b"])).sub.id, "a"); });
test("a renewal that Stripe hasn't tried yet: two hours, and not a minute after a failed try", () => {
  const made = (ms, o = {}) => inv(30, { status: "draft", attempt_count: 0, created: Math.floor((NOW - ms) / 1000), ...o }), f = (i) => ask([{ sub: sub("a"), invoices: [inv(-0.02), i] }]);
  assert.equal(f(made(3600e3)).status, "active"); assert.ok(f(made(3600e3)).end - NOW <= RENEWAL_PROCESSING_MS); assert.equal(f(made(7300e3)).status, "past_due"); assert.equal(f(made(60e3, { status: "open", attempt_count: 1 })).status, "past_due");
});
test("running at Stripe with no payment to show: not known, so nothing is decided", () => assert.throws(() => ask([{ sub: sub("a"), invoices: [] }]), /no payment proof/));
test("running, but its only month was refunded: closed", () => assert.equal(ask([{ sub: sub("a"), invoices: [inv(20, { charge: { refunded: true } })] }]).status, "canceled"));
test("time given by the team stays, whatever a subscription does", () => {
  const ended = [{ sub: sub("a", "canceled"), invoices: [inv(-1)] }], iso = (d) => new Date(NOW + d * DAY).toISOString();
  assert.deepEqual(ask(ended, { status: "active", current_period_end: null, stripe_subscription_id: null }), { keep: true }); assert.equal(day(ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: null })), 12); assert.equal(day(ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: "a", granted_until: iso(12) })), 12); assert.equal(ask(ended, { status: "active", current_period_end: iso(12), stripe_subscription_id: "a" }).status, "canceled");
});
test("no subscription anywhere: our record is left alone", () => assert.deepEqual(ask([]), { keep: true }));
