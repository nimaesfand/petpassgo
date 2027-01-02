// What Billing may say about the next Pet Vault month: until when somebody can cancel, and whether their bank wants them to confirm a payment.
// Read from Stripe at that moment. Nothing here opens, charges or cancels anything.
// Pure: no network, no database.
import { chargingSubscriptions, periodEnd } from "./billingRules.js";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

// The one running subscription. With none, or with two (a person looks at that), we say nothing.
export function theSubscription(subs) { const s = chargingSubscriptions(subs); return s.length === 1 ? s[0] : null; }

// Does this exact invoice wait for the customer's own yes at their bank? Only the newest invoice of their own running subscription, for a new
// month, not paid, not canceled. Stripe doesn't try such a payment again by itself. A card that was simply refused isn't one of these.
const ASKED = ["authentication_required", "payment_intent_authentication_failure"];
export function waitsForBank(sub, invoice) {
  const pi = invoice?.payment_intent;
  if (!sub || !["past_due", "unpaid"].includes(sub.status) || sub.cancel_at_period_end || sub.cancel_at) return false;
  if (!invoice?.id || invoice.id !== idOf(sub.latest_invoice) || idOf(invoice.subscription) !== sub.id || idOf(invoice.customer) !== idOf(sub.customer)) return false;
  if (invoice.status !== "open" || invoice.billing_reason !== "subscription_cycle" || !pi || typeof pi !== "object") return false;
  return pi.status === "requires_action" || (pi.status === "requires_payment_method" && ASKED.includes(pi.last_payment_error?.code));
}

// -> { state: "renews" | "ends" | "confirm" | "unknown", at } (at in ms). "renews": the billing month ends then, and canceling before it stops the renewal.
// It is the end of the month, not the minute of the charge.
export function renewalView(sub, invoice, now = Date.now()) {
  if (!sub) return { state: "unknown", at: null };
  if (waitsForBank(sub, invoice)) return { state: "confirm", at: null };
  const at = (sub.cancel_at || periodEnd(sub)) * 1000;
  if (!["active", "trialing"].includes(sub.status) || sub.pause_collection || !(at > now)) return { state: "unknown", at: null };
  return { state: sub.cancel_at_period_end || sub.cancel_at ? "ends" : "renews", at };
}

// Stripe's own payment page for that invoice, and no other address.
export function bankPage(invoice) { try { const u = new URL(invoice.hosted_invoice_url); return u.protocol === "https:" && u.hostname === "invoice.stripe.com" ? u.href : null; } catch { return null; } }

// "February 2, 2027 at 12:44 AM PST", in the reader's own time zone. Seconds are dropped, so the time shown is never later than the real one.
export const exactly = (ms, timeZone) => new Date(ms).toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", ...(timeZone ? { timeZone } : {}) });
