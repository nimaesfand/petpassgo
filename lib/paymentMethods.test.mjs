// A customer is offered cards and nothing else, whatever Stripe turns on by itself. Made-up Stripe.
import test from "node:test";
import assert from "node:assert/strict";
import { METHODS, METHODS_NAME, forgetMethods, methodsOn, paymentMethods, renewByCard } from "./paymentMethods.js";

const k = (value) => ({ available: true, display_preference: { overridable: null, preference: value, value } });
const DEFAULTS = { card: "on", link: "on", klarna: "on", cashapp: "on", amazon_pay: "on", apple_pay: "on", google_pay: "off", alipay: "off" };
const config = (o = {}) => ({ id: "pmc_1", object: "payment_method_configuration", name: METHODS_NAME, active: true, ...Object.fromEntries(Object.entries(DEFAULTS).map(([a, b]) => [a, k(b)])), ...o });
const make = (have = [], { stuck = false } = {}) => { const calls = []; return { calls, have, paymentMethodConfigurations: {
  list: async function* () { calls.push("list"); yield* have; },
  create: async (b) => { calls.push("create"); const c = config({ id: "pmc_new", name: b.name }); have.push(c); return c; },
  update: async (id, b) => { calls.push(`update ${Object.keys(b).sort().join(",")}`); const c = have.find((x) => x.id === id); if (!stuck) for (const [a, v] of Object.entries(b)) c[a] = k(v.display_preference.preference); return c; },
} }; };

test("the first time it is made, everything but cards is turned off, and it is remembered", async () => {
  forgetMethods(); const s = make([config({ id: "pmc_default", name: "Default" })]); assert.deepEqual(await paymentMethods(s), { payment_method_configuration: "pmc_new" });
  assert.deepEqual(methodsOn(s.have[1]), METHODS); assert.deepEqual(METHODS, ["card"]); assert.deepEqual(s.calls, ["list", "create", "update amazon_pay,apple_pay,cashapp,klarna,link"]);
  assert.ok(methodsOn(s.have[0]).length > 1, "the account's own default isn't touched"); await paymentMethods(s); assert.equal(s.calls.length, 3);
});
test("one that is right is used as it is; one that somebody changed is put right", async () => {
  const only = Object.fromEntries(Object.keys(DEFAULTS).map((a) => [a, k(a === "card" ? "on" : "off")]));
  forgetMethods(); const a = make([config(only)]); await paymentMethods(a); assert.deepEqual(a.calls, ["list"]);
  forgetMethods(); const b = make([config({ ...only, klarna: k("on"), card: k("off") })]); await paymentMethods(b); assert.deepEqual(b.calls, ["list", "update card,klarna"]);
});
test("if it can't be made sure, there is no payment page", async () => {
  forgetMethods(); await assert.rejects(paymentMethods(make([config()], { stuck: true })), /payment methods/);
  forgetMethods(); await assert.rejects(paymentMethods({ paymentMethodConfigurations: { list: async function* () { throw new Error("down"); } } }));
});
test("renewals by card only, and only for somebody who pays by card; nothing else is touched, and a fault stops nothing", async () => {
  const run = async (sub, type = "card", broken = false) => { const sent = []; const api = { paymentMethods: { retrieve: async () => { if (broken) throw new Error("down"); return { type }; } }, subscriptions: { update: async (id, b) => { sent.push([id, b]); } } }; return [await renewByCard(api, sub), sent]; };
  const sub = { id: "sub_1", status: "active", default_payment_method: "pm_1", payment_settings: { payment_method_types: null } }, want = [["sub_1", { payment_settings: { payment_method_types: ["card"] } }]];
  assert.deepEqual(await run(sub), [true, want]); assert.deepEqual(await run({ ...sub, default_payment_method: { type: "card" } }), [true, want]); assert.deepEqual(await run({ ...sub, payment_settings: { payment_method_types: ["card", "link"] } }), [true, want]);
  for (const s of [{ ...sub, payment_settings: { payment_method_types: ["card"] } }, { ...sub, default_payment_method: null }, { ...sub, status: "past_due" }, { ...sub, status: "canceled" }, null]) assert.deepEqual(await run(s), [false, []]);
  for (const t of ["link", "cashapp", "us_bank_account"]) assert.deepEqual(await run(sub, t), [false, []], t); assert.deepEqual(await run(sub, "card", true), [false, []]);
});
