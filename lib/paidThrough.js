// What a person has really paid for, worked out from payments that succeeded. A subscription's own period moves ahead as soon as it renews,
// whether or not the renewal was paid, so it is never used as proof.
// Pure: no network, no database.
import { mapStatus } from "./billingRules.js";

const at = (x) => (x ? Number(x) * 1000 : 0);

// The end of the Pet Vault time one invoice covers, in ms. A Travel Pass on the same invoice covers no time.
export function vaultEnd(invoice) {
  const lines = (invoice?.lines?.data || []).filter((l) => (l.type === "subscription" || l.price?.recurring) && !(l.amount < 0));
  return Math.max(0, ...lines.map((l) => at(l.period?.end)));
}
export const coversPass = (invoice) => (invoice?.lines?.data || []).some((l) => l.type !== "subscription" && !l.price?.recurring && l.amount > 0);
export const refundedInFull = (invoice) => invoice?.charge?.refunded === true;
const paid = (i) => i?.status === "paid";
export const paidEnd = (invoices) => Math.max(0, ...(invoices || []).filter((i) => paid(i) && !refundedInFull(i)).map(vaultEnd));

// Stripe makes a renewal's invoice first and charges the card about an hour later. Until that first try, nothing has failed and nothing is
// owed, so Pet Vault stays open, for two hours at most. It is not extra time after a failed payment: one failed try ends it at once.
export const RENEWAL_PROCESSING_MS = 2 * 3600 * 1000;
function renewing(sub, invoices, now) {
  const inv = (invoices || []).filter((i) => i.billing_reason === "subscription_cycle").sort((a, b) => b.created - a.created)[0];
  return sub.status === "active" && !!inv && ["draft", "open"].includes(inv.status) && !inv.attempt_count && at(inv.created) + RENEWAL_PROCESSING_MS > now ? at(inv.created) + RENEWAL_PROCESSING_MS : 0;
}

// facts: [{ sub, invoices }] for every subscription of this person, newest proof from Stripe. skip = subscriptions that were a duplicate and
// have been given back. row = our record. -> { keep: true } | { status, end, sub }. Throws when there is no proof either way.
export function membershipFrom({ facts, row, skip = new Set(), now = Date.now() }) {
  const mine = (facts || []).filter((f) => f.sub && !skip.has(f.sub.id) && mapStatus(f.sub.status));
  // Time given by the team. Older gifts only changed the end date, on a record with no subscription behind it.
  const gift = row?.status === "active" && !(facts || []).some((f) => f.sub?.id === row.stripe_subscription_id) ? Date.parse(row.current_period_end || "") || 0 : 0;
  const granted = Math.max(Date.parse(row?.granted_until || "") || 0, gift);
  // Given by the team without an end or a subscription: no subscription can end it.
  if (row?.status === "active" && !row.current_period_end && !row.stripe_subscription_id) return { keep: true };
  if (!mine.length) return { keep: true };
  const scored = mine.map(({ sub, invoices }) => ({ sub, invoices, end: paidEnd(invoices), open: Math.max(paidEnd(invoices), renewing(sub, invoices, now)) }))
    .sort((a, b) => b.open - a.open || (b.sub.created || 0) - (a.sub.created || 0));
  const best = scored[0];
  if (Math.max(best.open, granted) > now) return { status: "active", end: Math.max(best.open, granted), sub: best.sub };
  // Running at Stripe with not one invoice to show for it: we don't know, and not knowing closes nothing.
  if (scored.some((s) => ["active", "trialing"].includes(s.sub.status) && !(s.invoices || []).some(paid))) throw new Error("no payment proof for a running subscription yet");
  const owing = scored.find((s) => ["past_due", "unpaid"].includes(s.sub.status) || (["active", "trialing"].includes(s.sub.status) && !(s.invoices || []).filter(paid).every(refundedInFull)));
  const shown = owing || best;
  return { status: owing ? "past_due" : "canceled", end: shown.end || null, sub: shown.sub };
}
