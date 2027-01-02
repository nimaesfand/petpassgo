// What a person has really paid for, worked out from payments that succeeded. A subscription's own period moves ahead as soon as it renews,
// whether or not the renewal was paid, so it is never used as proof.
// Pure: no network, no database.
import { chargingSubscriptions, mapStatus, periodEnd } from "./billingRules.js";

const at = (x) => (x ? Number(x) * 1000 : 0);

// The end of the Pet Vault time one invoice covers, in ms. A Travel Pass on the same invoice covers no time.
export function vaultEnd(invoice) {
  const lines = (invoice?.lines?.data || []).filter((l) => (l.type === "subscription" || l.price?.recurring) && !(l.amount < 0));
  return Math.max(0, ...lines.map((l) => at(l.period?.end)));
}
export const coversPass = (invoice) => (invoice?.lines?.data || []).some((l) => l.type !== "subscription" && !l.price?.recurring && l.amount > 0);
// All of it came back, by refunds that went through. "back" is the sum of those (lib/stripeServer.js). A refund that is on its way, or one
// the bank sent back, returns nothing.
export const refundedInFull = (invoice) => !!invoice?.charge?.amount && invoice.back >= invoice.charge.amount;
const paid = (i) => i?.status === "paid";
export const paidEnd = (invoices) => Math.max(0, ...(invoices || []).filter((i) => paid(i) && !refundedInFull(i)).map(vaultEnd));

// Was a renewal tried and not paid? Stripe writes the invoice first and charges the card later. Until that first try nothing has failed.
function renewalFailed(sub, invoices) {
  if (["past_due", "unpaid"].includes(sub.status)) return true;
  const last = (invoices || []).filter((i) => i.billing_reason === "subscription_cycle").sort((a, b) => b.created - a.created)[0];
  return !!last && !paid(last) && (last.attempt_count > 0 || ["void", "uncollectible"].includes(last.status));
}

// facts: [{ sub, invoices }] for every subscription of this person, newest proof from Stripe. skip = subscriptions that were a duplicate and
// have been given back. row = our record. Throws when there is no proof either way.
// -> { keep: true, unexplained? } | { status, end, sub, unexplained? }
//    status "active" with an end that has passed = the paid time is over and the renewal hasn't been tried yet. Pet Vault is closed then:
//    only time that was paid for, or given by the team, is open. Nothing is added for the time a payment takes.
//    unexplained = the record has time on it that no payment and no gift on file explains. It is left there and a person looks at it.
//    gift = the end of a gift that only the end date showed. It is written down as a gift, so the next look still knows.
export function membershipFrom({ facts, row, skip = new Set(), now = Date.now() }) {
  const mine = (facts || []).filter((f) => f.sub && !skip.has(f.sub.id) && mapStatus(f.sub.status));
  const active = row?.status === "active", has = Date.parse(row?.current_period_end || "") || 0, alone = !row?.stripe_subscription_id, onFile = Date.parse(row?.granted_until || "") || 0;
  // Given by the team without an end: no subscription can end it. With a subscription on the same record we can't tell who gave it.
  if (active && !row.current_period_end) return alone || onFile > now ? { keep: true } : { keep: true, unexplained: true };
  if (!mine.length) return { keep: true };
  // Time given by the team. Older gifts only changed the end date: on a record with no subscription behind it that is what it must be.
  const gift = active && alone && has > now && has > onFile;
  let granted = gift ? has : onFile;
  const scored = mine.map(({ sub, invoices }) => ({ sub, invoices, end: paidEnd(invoices) })).sort((a, b) => b.end - a.end || (b.sub.created || 0) - (a.sub.created || 0)), best = scored[0];
  // On a record WITH a subscription an older gift looks like any other date. A date Stripe knows came from Stripe. Any other one stays.
  const ends = (facts || []).flatMap(({ sub, invoices }) => [periodEnd(sub) * 1000, at(sub.cancel_at), at(sub.trial_end), ...(invoices || []).map(vaultEnd)]);
  const unexplained = active && !alone && has > now && has > Math.max(best.end, granted) && !ends.some((e) => e && Math.abs(e - has) < 60000);
  if (unexplained) granted = has;
  const end = Math.max(best.end, granted), flag = { ...(unexplained ? { unexplained: true } : {}), ...(gift ? { gift: has } : {}) };
  if (end > now) return { status: "active", end, sub: best.sub, ...flag };
  // Running at Stripe with not one paid invoice to show for it: we don't know, and not knowing closes nothing.
  if (scored.some((s) => ["active", "trialing"].includes(s.sub.status) && !(s.invoices || []).some(paid))) throw new Error("no payment proof for a running subscription yet");
  const live = scored.filter((s) => chargingSubscriptions([s.sub]).length && (renewalFailed(s.sub, s.invoices) || !((s.invoices || []).some(paid) && s.invoices.filter(paid).every(refundedInFull))));
  const owing = live.find((s) => renewalFailed(s.sub, s.invoices)), waiting = live.find((s) => !renewalFailed(s.sub, s.invoices)), shown = waiting || owing || best;
  return { status: waiting ? "active" : owing ? "past_due" : "canceled", end: shown.end || (waiting ? now : null), sub: shown.sub };
}

// Which Pet Vault month did a refund give back? Decided before anything is canceled or closed.
// at = when the refund was made, in ms. invoice = the one behind the refunded payment. all = every invoice of that subscription.
// -> "current"   the month that was running when it was refunded, and nothing else pays for it: it ends and doesn't renew
//    "older"     a month that was already over then: nothing ends
//    "covered"   another payment pays for the same month or a later one: nothing ends
//    "unclear"   anything we can't read for certain: a person decides, and nothing is touched
export function refundedMonth({ invoice, all, at: when, charge }) {
  const lines = (invoice?.lines?.data || []).filter((l) => l.type === "subscription" || l.price?.recurring), line = lines[0];
  const start = at(line?.period?.start), end = at(line?.period?.end);
  if (lines.length !== 1 || !(line.amount > 0) || !start || !end || !paid(invoice) || invoice.amount_paid !== charge?.amount) return "unclear";
  if (end <= when) return "older";
  if (start > when) return "unclear";
  return paidEnd((all || []).filter((i) => i.id !== invoice.id)) >= end ? "covered" : "current";
}
