// The decisions behind Pet Vault payments, kept apart from Stripe and the database so each one can be tested on its own.
// Pure: no network, no database.

// Our three stored states. null = nothing to store yet (a first payment that hasn't finished, or a paused subscription).
export function mapStatus(s) {
  if (s === "active" || s === "trialing") return "active";
  if (s === "past_due" || s === "unpaid") return "past_due";
  if (s === "canceled" || s === "incomplete_expired") return "canceled";
  return null;
}

export const periodEnd = (sub) => sub?.current_period_end || sub?.items?.data?.[0]?.current_period_end || 0;

const RANK = { active: 2, past_due: 1, canceled: 0 };
// The subscription that decides access. A person can have an old one that ended and a new one that is paid; the old one must never win.
export function bestSubscription(subs) {
  return [...(subs || [])].filter((s) => s && mapStatus(s.status)).sort((a, b) =>
    RANK[mapStatus(b.status)] - RANK[mapStatus(a.status)] || periodEnd(b) - periodEnd(a) || (b.created || 0) - (a.created || 0))[0] || null;
}

// Subscriptions that are still charging, or will try to. More than one means this person is paying twice.
export const chargingSubscriptions = (subs) => (subs || []).filter((s) => ["active", "trialing", "past_due", "unpaid"].includes(s?.status));

export const rowIsActive = (row, now = Date.now()) => !!row && row.status === "active" && (!row.current_period_end || Date.parse(row.current_period_end) > now);

// May this person start Pet Vault? row = our record, worked out from payments just now. subs = every subscription Stripe has for them.
// sure = false when their payments couldn't be read. "member" means the access is really open here: a subscription that is running at Stripe
// stops a second one from being sold, but on its own it never says that anything is open.
// -> "member" | "past_due" | "renewing" | "checking" | "pending" | "none". Only "none" may pay.
export function vaultState(row, subs, { now = Date.now(), sure = true } = {}) {
  if (rowIsActive(row, now)) return "member";
  if (chargingSubscriptions(subs).length) return !sure ? "checking" : row?.status === "past_due" ? "past_due" : row?.status === "active" ? "renewing" : "checking";
  if ((subs || []).some((s) => s?.status === "incomplete")) return "pending";
  return "none";
}

// How a refund is described to the person who looks at it. What it does to access: lib/refunds.js.
export function refundLine(charge) {
  const all = charge?.amount || 0, back = charge?.amount_refunded || 0, money = (c) => `$${(c / 100).toFixed(2)} ${String(charge?.currency || "usd").toUpperCase()}`;
  return back >= all && all > 0 ? `Full refund: ${money(back)}.` : `Partial refund: ${money(back)} of ${money(all)}.`;
}
