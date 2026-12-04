import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { noStoreFetch } from "./noStoreFetch";
import { serviceClient } from "./serverEmail";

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

// What customers see in Stripe, on receipts and in the portal (B1.9).
const PRODUCT_NAME = { member_pass: "Travel Pass", membership: "Pet Vault" };
const named = new Set();
// Renames the product behind a price once per server instance, if it still has an old name.
export async function ensureProductName(kind, id) {
  const want = PRODUCT_NAME[kind];
  if (!want || named.has(id)) return;
  try {
    const p = await stripe().prices.retrieve(id, { expand: ["product"] });
    const prod = p.product;
    if (prod && typeof prod === "object" && !prod.deleted && prod.name !== want) await stripe().products.update(prod.id, { name: want });
    named.add(id);
  } catch (e) { console.error("product_name", kind, e?.message); }
}

export async function priceId(kind) {
  const id = await rawPriceId(kind);
  await ensureProductName(kind, id);
  return id;
}

async function rawPriceId(kind) {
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

export async function isMember(sb, userId) {
  const { data } = await sb.from("memberships").select("status,current_period_end").eq("user_id", userId).maybeSingle();
  return !!data && data.status === "active" && (!data.current_period_end || new Date(data.current_period_end) > new Date());
}

export async function customerFor(sb, user) {
  const { data } = await sb.from("stripe_customers").select("customer_id").eq("user_id", user.id).maybeSingle();
  if (data?.customer_id) {
    // A saved id can belong to the other Stripe mode (test vs live) or be deleted; then make a fresh one.
    let existing = null;
    try { existing = await stripe().customers.retrieve(data.customer_id); } catch (e) { if (e?.code !== "resource_missing") throw e; }
    if (existing && !existing.deleted) { try { await stripe().customers.update(existing.id, { email: user.email }); } catch {} return existing.id; }
  }
  const mode = (process.env.STRIPE_SECRET_KEY || "").includes("_live_") ? "live" : "test";
  const c = await stripe().customers.create({ email: user.email, metadata: { user_id: user.id } }, { idempotencyKey: `cust_${mode}_${user.id}_${data?.customer_id || "new"}` });
  await sb.from("stripe_customers").upsert({ user_id: user.id, customer_id: c.id });
  return c.id;
}

export function siteUrl(req) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || "https";
  return `${proto}://${host}`;
}

export function mapStatus(s) {
  if (s === "active" || s === "trialing") return "active";
  if (s === "past_due" || s === "unpaid") return "past_due";
  if (s === "canceled" || s === "incomplete_expired") return "canceled";
  return null; // incomplete / paused: don't grant
}

export async function userIdForCustomer(sb, customerId) {
  const { data } = await sb.from("stripe_customers").select("user_id").eq("customer_id", customerId).maybeSingle();
  return data?.user_id || null;
}

export async function syncSubscription(sb, subIn, userIdHint) {
  let sub = subIn;
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = userIdHint || sub.metadata?.user_id || (await userIdForCustomer(sb, customerId));
  if (!userId) return;
  let status = mapStatus(sub.status);
  if (!status) return;
  // A second subscription being cancelled (a duplicate checkout) never ends the member's
  // real one: if the customer still has another active subscription, record that one.
  if (status !== "active") {
    try {
      const act = await stripe().subscriptions.list({ customer: customerId, status: "active", limit: 3 });
      const other = act.data.find((x) => x.id !== sub.id);
      if (other) { sub = other; status = "active"; }
    } catch (e) { console.error("sync_other_active", e?.message); }
  }
  const end = sub.current_period_end || sub.items?.data?.[0]?.current_period_end;
  const { error } = await sb.from("memberships").upsert({
    user_id: userId,
    status,
    current_period_end: end ? new Date(end * 1000).toISOString() : null,
    stripe_customer_id: customerId,
    stripe_subscription_id: sub.id,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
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
