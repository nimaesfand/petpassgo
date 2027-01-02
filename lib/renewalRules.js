// Which renewal may be charged right away. Pure: no network, no database.
const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

// Only the untouched invoice of the month that has just begun, on a subscription that runs and renews by card. Anything a person has changed or
// paused in Stripe, anything that was tried before, and every other kind of invoice is left to Stripe and to that person.
export function renewalToCharge(sub, invoice, now = Date.now()) {
  if (!sub || !invoice || sub.status !== "active" || sub.pause_collection || sub.cancel_at_period_end || sub.ended_at) return false;
  if (sub.collection_method && sub.collection_method !== "charge_automatically") return false;
  if (invoice.collection_method && invoice.collection_method !== "charge_automatically") return false;
  if (invoice.billing_reason !== "subscription_cycle" || invoice.status !== "draft" || invoice.auto_advance === false || invoice.attempt_count > 0) return false;
  if (idOf(invoice.subscription) && idOf(invoice.subscription) !== sub.id) return false;
  const lines = invoice.lines?.data || [], month = lines[0];
  // One Pet Vault month and nothing else, and it has begun.
  return lines.length === 1 && month.amount > 0 && !!month.period?.start && month.period.start * 1000 <= now && month.period.end * 1000 > now;
}

// Stripe didn't answer, was busy, or had a fault of its own. A refused card isn't one of those.
export const worthAnotherTry = (e) => !e?.statusCode || e.statusCode >= 500 || e.statusCode === 429 || e.statusCode === 409;
