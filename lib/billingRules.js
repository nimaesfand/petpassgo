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

// May this person start Pet Vault? row = our record, subs = every subscription Stripe has for them.
// -> "member" | "past_due" | "pending" | "none". Only "none" may pay.
export function vaultState(row, subs, now = Date.now()) {
  if (rowIsActive(row, now)) return "member";
  const best = bestSubscription(subs);
  const state = best && mapStatus(best.status);
  if (state === "active") return "member";
  if (state === "past_due") return "past_due";
  if ((subs || []).some((s) => s?.status === "incomplete")) return "pending";
  return "none";
}

// Payment pages this person already has at Stripe for the same thing (starting Pet Vault, or the same trip).
// done = a finished one: the money is in or on its way. reuse = an open page for exactly this purchase. close = open pages for another.
export function earlierPages(sessions, { plan, tripId = "" }) {
  const starts = (s) => s.mode === "subscription";
  const wantsVault = plan === "membership" || plan === "join";
  const same = (sessions || []).filter((s) => s && !s.metadata?.guest_checkout_id && ((wantsVault && starts(s)) || (tripId && s.metadata?.trip_id === tripId)));
  const open = same.filter((s) => s.status === "open" && s.url).sort((a, b) => a.created - b.created || (a.id < b.id ? -1 : 1));
  const exact = open.filter((s) => s.metadata?.plan === plan && (s.metadata?.trip_id || "") === (tripId || ""));
  return {
    tripDone: !!tripId && same.some((s) => s.status === "complete" && s.metadata?.trip_id === tripId),
    vaultPending: wantsVault && same.some((s) => starts(s) && s.status === "complete" && s.payment_status === "unpaid"),
    reuse: exact[0] || null,
    close: open.filter((s) => s !== exact[0]).map((s) => s.id),
  };
}

// What a refund notice says. Access is never changed by it: what a refund does to access is the founder's open decision.
export function refundLine(charge) {
  const all = charge?.amount || 0, back = charge?.amount_refunded || 0, money = (c) => `$${(c / 100).toFixed(2)} ${String(charge?.currency || "usd").toUpperCase()}`;
  return back >= all && all > 0 ? `Full refund: ${money(back)}.` : `Partial refund: ${money(back)} of ${money(all)}.`;
}
