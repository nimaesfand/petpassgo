import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { noStoreFetch } from "./noStoreFetch";
import { serviceClient } from "./serverEmail";
import { bestSubscription, chargingSubscriptions, mapStatus, periodEnd, rowIsActive } from "./billingRules";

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
  const { data, error } = await sb.from("memberships").select("status,current_period_end,stripe_customer_id,stripe_subscription_id").eq("user_id", userId).maybeSingle();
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
    try { for (const s of (await stripe().subscriptions.list({ customer, status: "all", limit: 100 })).data) out.set(s.id, s); }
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

// Writes our record from what Stripe says NOW, never from the message that prompted it: messages can arrive late, twice or out of
// order, and an old subscription ending must not close a newer paid one. Returns how many subscriptions are still charging.
export async function syncSubscription(sb, sub, userIdHint) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = userIdHint || sub.metadata?.user_id || (await userIdForCustomer(sb, customerId));
  if (!userId) return { userId: null, charging: 0 };
  const row = await membershipRow(sb, userId);
  const subs = await subscriptionsFor(sb, userId, row, customerId);
  const best = bestSubscription(subs), charging = chargingSubscriptions(subs).length;
  if (!best) return { userId, charging };
  const status = mapStatus(best.status);
  // A membership given by the team has no subscription behind it, so no subscription can end it.
  if (status !== "active" && rowIsActive(row) && !subs.some((s) => s.id === row.stripe_subscription_id)) return { userId, charging };
  const end = periodEnd(best);
  const { error } = await sb.from("memberships").upsert({
    user_id: userId,
    status,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    stripe_customer_id: typeof best.customer === "string" ? best.customer : best.customer.id,
    stripe_subscription_id: best.id,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  return { userId, charging };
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
