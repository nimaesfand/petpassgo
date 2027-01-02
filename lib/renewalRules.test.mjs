// Which renewal is charged right away. Made-up data.
import test from "node:test";
import assert from "node:assert/strict";
import { renewalToCharge, worthAnotherTry } from "./renewalRules.js";

const NOW = Date.parse("2027-02-01T10:00:00Z"), s = (d) => NOW / 1000 + d * 86400;
const sub = (o = {}) => ({ id: "sub_1", status: "active", collection_method: "charge_automatically", cancel_at_period_end: false, ...o });
const line = (o = {}) => ({ type: "subscription", amount: 699, period: { start: s(0), end: s(28) }, ...o });
const inv = (o = {}) => ({ id: "in_1", status: "draft", billing_reason: "subscription_cycle", auto_advance: true, attempt_count: 0, subscription: "sub_1", collection_method: "charge_automatically", lines: { data: [line()] }, ...o });
test("the fresh invoice of the month that has just begun is charged", () => assert.equal(renewalToCharge(sub(), inv(), NOW), true));
test("everything else is left alone", () => {
  for (const [why, a, b] of [
    ["ends with this month", sub({ cancel_at_period_end: true }), inv()], ["card failed before", sub({ status: "past_due" }), inv()], ["canceled", sub({ status: "canceled" }), inv()], ["paused in Stripe", sub({ pause_collection: { behavior: "void" } }), inv()], ["paid by invoice", sub({ collection_method: "send_invoice" }), inv()],
    ["paid", sub(), inv({ status: "paid" })], ["already open", sub(), inv({ status: "open" })], ["tried before", sub(), inv({ attempt_count: 1 })], ["held by a person", sub(), inv({ auto_advance: false })], ["first payment", sub(), inv({ billing_reason: "subscription_create" })], ["made by hand", sub(), inv({ billing_reason: "manual" })], ["another subscription's", sub(), inv({ subscription: "sub_2" })],
    ["something was added", sub(), inv({ lines: { data: [line(), line({ type: "invoiceitem", amount: 1499 })] } })], ["a credit", sub(), inv({ lines: { data: [line({ amount: -699 })] } })], ["nothing to pay", sub(), inv({ lines: { data: [line({ amount: 0 })] } })], ["not begun", sub(), inv({ lines: { data: [line({ period: { start: s(1), end: s(29) } })] } })], ["long over", sub(), inv({ lines: { data: [line({ period: { start: s(-40), end: s(-10) } })] } })], ["no invoice", sub(), null],
  ]) assert.equal(renewalToCharge(a, b, NOW), false, why);
});
test("a refused card isn't tried again by us; a silent Stripe is", () => {
  for (const c of [402, 400, 404]) assert.equal(worthAnotherTry({ statusCode: c }), false, String(c));
  for (const c of [500, 503, 429, 409, undefined]) assert.equal(worthAnotherTry({ statusCode: c }), true, String(c));
});
