import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { noStoreFetch } from "./noStoreFetch";
import { serviceClient } from "./serverEmail";
import { chargingSubscriptions, mapStatus, rowIsActive } from "./billingRules";
import { membershipFrom } from "./paidThrough";
import { alertPerson } from "./paymentAlert";
import { renewByCard } from "./paymentMethods";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

export const LOOKUP = { pass: "ppg_travel_pass_2999", member_pass: "ppg_member_pass_1499", membership: "ppg_membership_monthly_699" };
// When a price changes, the new Stripe price is created automatically the first time it's
// needed (in test on previews, in live on production), on the same product as the old one.
const NEW_PRICE = {
  ppg_travel_pass_2999: { from: "ppg_travel_pass_4999", unit_amount: 2999 },
  ppg_member_pass_1499: { from: "ppg_member_pass_1999", unit_amount: 1499 },
};
const ENV_PRICE = { pass: "STRIPE_PRICE_PASS", member_pass: "STRIPE_PRICE_MEMBER_PASS", membership: "STRIPE_PRICE_MEMBERSHIP" };

export function stripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY missing");
  return new Stripe(key);
}

export async function priceId(kind) {
  if (process.env[ENV_PRICE[kind]]) return process.env[ENV_PRICE[kind]];
  const key = LOOKUP[kind];
  const r = await stripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (r.data[0]) return r.data[0].id;
  const plan = NEW_PRICE[key];
  if (!plan) throw new Error(`price ${kind} missing`);
  const old = await stripe().prices.list({ lookup_keys: [plan.from], limit: 1 });
  const product = old.data[0] && (typeof old.data[0].product === "string" ? old.data[0].product : old.data[0].product?.id);
  if (!product) throw new Error(`price ${kind} missing`);
  try {
    const created = await stripe().prices.create({ product, currency: old.data[0].currency || "usd", unit_amount: plan.unit_amount, lookup_key: key, nickname: key });
    return created.id;
  } catch (e) {
    // Another request created it first: use that one.
    const again = await stripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
    if (again.data[0]) return again.data[0].id;
    throw e;
  }
}

export async function userFromReq(req) {
  const token = req.headers.get("x-sb-token") || "";
  if (!token) return null;
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false }, global: { fetch: noStoreFetch } });
  const { data } = await sb.auth.getUser(token);
  return data?.user || null;
}

// Our record of this person's Pet Vault. A failed read throws: "we couldn't look" must never be taken for "not a member".
export async function membershipRow(sb, userId) {
  const { data, error } = await sb.from("memberships").select("status,current_period_end,stripe_customer_id,stripe_subscription_id,granted_until,updated_at").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function isMember(sb, userId) {
  return rowIsActive(await membershipRow(sb, userId));
}

// Every subscription Stripe has for this person, across each customer number we know for them.
export async function subscriptionsFor(sb, userId, row, alsoCustomer = null) {
  const { data, error } = await sb.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  const out = new Map();
  for (const customer of new Set([alsoCustomer, data?.customer_id, row?.stripe_customer_id].filter(Boolean))) {
    try { for await (const s of stripe().subscriptions.list({ customer, status: "all", limit: 100 })) out.set(s.id, s); }
    catch (e) { if (e?.code !== "resource_missing") throw e; } // a number from the other Stripe mode, or deleted
  }
  return [...out.values()];
}

export async function customerFor(sb, user) {
  const { data, error } = await sb.from("stripe_customers").select("customer_id").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (data?.customer_id) {
    // A saved id can belong to the other Stripe mode (test vs live) or be deleted; then make a fresh one.
    let existing = null;
    try { existing = await stripe().customers.retrieve(data.customer_id); } catch (e) { if (e?.code !== "resource_missing") throw e; }
    if (existing && !existing.deleted) { try { await stripe().customers.update(existing.id, { email: user.email }); } catch {} return existing.id; }
  }
  const mode = (process.env.STRIPE_SECRET_KEY || "").includes("_live_") ? "live" : "test";
  const c = await stripe().customers.create({ email: user.email, metadata: { user_id: user.id } }, { idempotencyKey: `cust_${mode}_${user.id}_${data?.customer_id || "new"}` });
  const saved = await sb.from("stripe_customers").upsert({ user_id: user.id, customer_id: c.id });
  if (saved.error) throw saved.error;
  return c.id;
}

export function siteUrl(req) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

export async function userIdForCustomer(sb, customerId) {
  const { data, error } = await sb.from("stripe_customers").select("user_id").eq("customer_id", customerId).maybeSingle();
  if (error) throw error;
  return data?.user_id || null;
}

// What really went back to the customer. Stripe already calls a charge refunded while the refund is on its way, and a refund can be sent back
// by the bank later, so each refund's own state is read. -> { full, back, waiting, failed, refunds, lastAt }
export async function moneyBack(charge) {
  const refunds = [];
  for await (const r of stripe().refunds.list({ charge: charge.id, limit: 100 })) refunds.push(r);
  const done = refunds.filter((r) => r.status === "succeeded"), back = done.reduce((n, r) => n + (r.amount || 0), 0);
  return { full: charge.amount > 0 && back >= charge.amount, back, refunds, done, waiting: refunds.filter((r) => ["pending", "requires_action"].includes(r.status)), failed: refunds.filter((r) => ["failed", "canceled"].includes(r.status)), lastAt: Math.max(0, ...done.map((r) => (r.created || 0) * 1000)) };
}

// Has all of this checkout's payment gone back? Then there is nothing left to deliver. A purchase that cost nothing wasn't refunded.
export async function paymentReturned(session) {
  const pi = idOf(session?.payment_intent), inv = idOf(session?.invoice); let charge = null;
  if (inv) charge = idOf((await stripe().invoices.retrieve(inv)).charge);
  else if (pi) charge = idOf((await stripe().paymentIntents.retrieve(pi)).latest_charge);
  if (!charge) return false;
  const c = await stripe().charges.retrieve(charge);
  return c.amount_refunded > 0 && (await moneyBack(c)).full;
}

// Every invoice of one subscription, with its charge and what was given back of it ("back").
export async function invoicesOf(subscription) {
  const out = [];
  for await (const i of stripe().invoices.list({ subscription, limit: 100, expand: ["data.charge"] })) out.push(i.charge?.amount_refunded > 0 ? { ...i, back: (await moneyBack(i.charge)).back } : { ...i, back: 0 });
  return out;
}

// Subscriptions that were sold twice and given back. Their refund can be a part of an invoice, so the invoice alone doesn't show it.
async function givenBack(sb, userId) {
  const { data, error } = await sb.from("guest_refunds").select("stripe_subscription_id").eq("user_id", userId).eq("reason", "duplicate_membership").eq("subscription_canceled", true);
  if (error) throw error;
  return new Set((data || []).map((x) => x.stripe_subscription_id).filter(Boolean));
}

// Writes our record from what Stripe says NOW, never from the message that prompted it: messages can arrive late, twice or out of order.
// Two workers can also overlap: one may have asked Stripe earlier and save later. So our record is read BEFORE Stripe is asked, and it is
// only saved if nobody saved it since. Otherwise everything is asked again. An older answer can never replace a newer one.
// -> { userId, charging, row }
export async function syncMembership(sb, userId, alsoCustomer = null) {
  for (let turn = 0; turn < 6; turn++) {
    const row = await membershipRow(sb, userId);
    const subs = await subscriptionsFor(sb, userId, row, alsoCustomer);
    const facts = [];
    for (const sub of subs) if (mapStatus(sub.status)) facts.push({ sub, invoices: await invoicesOf(sub.id) });
    const skip = await givenBack(sb, userId), charging = chargingSubscriptions(subs.filter((s) => !skip.has(s.id))).length;
    const d = membershipFrom({ facts, row, skip });
    // Time nobody can explain is never taken away by a comparison. A person finds out where it came from.
    if (d.unexplained) await alertPerson(sb, "grant_review", `member:${userId}`, ["This Pet Vault is open for longer than its payments explain, and no gift from the team is on file.", "Nothing was taken away. Find out who gave it and until when, then write that date down as a gift, or end it by hand."]);
    if (d.keep) return { userId, charging, row };
    const next = { status: d.status, current_period_end: d.end ? new Date(d.end).toISOString() : null, stripe_customer_id: typeof d.sub.customer === "string" ? d.sub.customer : d.sub.customer.id, stripe_subscription_id: d.sub.id, ...(d.gift ? { granted_until: new Date(d.gift).toISOString() } : {}) };
    const stamp = new Date(Math.max(Date.now(), Date.parse(row?.updated_at || 0) + 1)).toISOString(); // always later than the one it replaces
    if (!row) {
      const { error } = await sb.from("memberships").insert({ user_id: userId, ...next, updated_at: stamp });
      if (!error) return { userId, charging, row: next };
      if (error.code !== "23505") throw error;
    } else {
      const { data, error } = await sb.from("memberships").update({ ...next, updated_at: stamp }).eq("user_id", userId).eq("updated_at", row.updated_at).select("user_id");
      if (error) throw error;
      if (data?.length) return { userId, charging, row: { ...row, ...next } };
    }
  }
  throw new Error("the membership kept changing while it was being saved");
}

export async function syncSubscription(sb, sub, userIdHint) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = userIdHint || sub.metadata?.user_id || (await userIdForCustomer(sb, customerId));
  if (!userId) return { userId: null, charging: 0, row: null };
  const done = await syncMembership(sb, userId, customerId);
  await renewByCard(stripe(), sub);
  return done;
}

export async function receiptFor(o) {
  try {
    const pi = typeof o.payment_intent === "string" ? o.payment_intent : o.payment_intent?.id;
    if (pi) { const x = await stripe().paymentIntents.retrieve(pi, { expand: ["latest_charge"] }); if (x.latest_charge?.receipt_url) return x.latest_charge.receipt_url; }
    const inv = typeof o.invoice === "string" ? o.invoice : o.invoice?.id;
    if (inv) { const x = await stripe().invoices.retrieve(inv); return x.hosted_invoice_url || null; }
  } catch {}
  return null;
}

export { serviceClient };
