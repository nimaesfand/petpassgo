import { stripe, syncMembership, syncSubscription, receiptFor, membershipRow, paymentReturned, priceId } from "./stripeServer";
import { saveMarketingConsent } from "./marketingServer";
import { marketingSourceForPlan } from "./marketing";
import { alertPerson, closeCase } from "./paymentAlert";
import { tripPrint } from "./tripPrint";
import { attachTrip } from "./attachTrip";
import { chargingSubscriptions, rowIsActive } from "./billingRules";
import { keyForPurchase, tripHold } from "./tripHold";

// Pay-first checkout: signed-out buyers pay on Stripe, then create a password on /welcome
// (or log in / sign up later with the same email) and the purchase is attached to the account.

const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;

function namesFrom(session) {
  const f = {};
  for (const c of session.custom_fields || []) f[c.key] = (c.text?.value || "").trim().slice(0, 60);
  const full = (session.customer_details?.name || "").trim();
  return { first_name: f.first_name || full.split(" ")[0] || "", last_name: f.last_name || full.split(" ").slice(1).join(" ") || "" };
}

export function isPaid(session) {
  return session?.status === "complete" && (session.payment_status === "paid" || session.payment_status === "no_payment_required");
}

function paidFields(session) {
  const n = namesFrom(session);
  const id = (x) => (typeof x === "string" ? x : x?.id || null);
  return {
    stripe_checkout_session_id: session.id,
    stripe_customer_id: id(session.customer),
    stripe_subscription_id: id(session.subscription),
    stripe_payment_intent_id: id(session.payment_intent),
    stripe_invoice_id: id(session.invoice),
    email: (session.customer_details?.email || session.customer_email || "").toLowerCase() || null,
    first_name: n.first_name || null,
    last_name: n.last_name || null,
    amount_cents: typeof session.amount_total === "number" ? session.amount_total : null,
    currency: session.currency || "usd",
    paid_at: new Date().toISOString(),
  };
}

// Save Stripe's paid details on the guest row (idempotent). Returns the row.
async function markPaid(sb, session) {
  const gid = session.metadata?.guest_checkout_id;
  if (!gid) return null;
  const { data: row, error: readErr } = await sb.from("guest_checkouts").select("*").eq("id", gid).maybeSingle();
  if (readErr) throw readErr;
  if (!row) return null;
  if (row.stripe_checkout_session_id && row.stripe_checkout_session_id !== session.id) return null;
  if (row.paid_at) return row;
  const { data: upd, error } = await sb.from("guest_checkouts").update(paidFields(session)).eq("id", gid).select("*").single();
  if (error) throw error;
  return upd;
}

export async function userIdByEmail(sb, email) {
  if (!email) return null;
  const { data, error } = await sb.rpc("auth_user_id_by_email", { p_email: email });
  if (error) throw error;
  return data || null;
}

// Webhook: a guest paid. Record it; if an account with that email already exists, attach it now.
export async function recordGuestPayment(sb, session) {
  if (!isPaid(session)) return;
  const row = await markPaid(sb, session);
  if (!row) return;
  if (row.claimed_at) return resumeClaim(sb, row.id, session);
  const uid = await userIdByEmail(sb, row.email);
  if (uid) return claimGuestCheckout(sb, row, uid, session);
}

// A guest purchase with this email that is paid and still has no account. Stripe is asked too, in case its message hasn't arrived.
export async function paidAndWaiting(sb, email) {
  for (const s of (await stripe().checkout.sessions.list({ customer_details: { email }, limit: 20 })).data)
    if (s.metadata?.guest_checkout_id && isPaid(s)) await markPaid(sb, s);
  const { data, error } = await sb.from("guest_checkouts").select("id,stripe_checkout_session_id,stripe_invoice_id,stripe_payment_intent_id").eq("email", email).is("claimed_at", null).is("finished_at", null).not("paid_at", "is", null).order("paid_at", { ascending: false }).limit(5);
  if (error) throw error;
  for (const row of data || []) if (!(await settleReturned(sb, row))) return row;
  return null;
}

// Paid, never picked up, and refunded in full since: nothing is owed. -> true when that is so, and then it is settled.
export async function settleReturned(sb, row) {
  if (!(await returned(row))) return false;
  const { error } = await sb.from("guest_checkouts").update({ finished_at: new Date().toISOString() }).eq("id", row.id).is("claimed_at", null);
  if (error) throw error;
  await closeCase(sb, "unfinished", row.stripe_checkout_session_id || row.id, "it was refunded in full");
  return true;
}
const returned = (row) => paymentReturned({ invoice: row.stripe_invoice_id, payment_intent: row.stripe_payment_intent_id });

// Retrieve + verify a guest session from Stripe (never trust the client). Returns { session, row } or null.
export async function loadPaidGuestSession(sb, sessionId) {
  if (!SESSION_ID.test(String(sessionId || ""))) return null;
  let session;
  // "No such payment" is an answer. Any other failure is not, and must not tell a buyer their payment doesn't exist.
  try { session = await stripe().checkout.sessions.retrieve(sessionId); } catch (e) { if (e?.code === "resource_missing") return null; throw e; }
  if (!session.metadata?.guest_checkout_id || !isPaid(session)) return null;
  const row = await markPaid(sb, session);
  if (!row) return null;
  return { session, row };
}

// Is everything this purchase paid for really there? A purchase on file, or our mark at Stripe, doesn't show that: both can be written
// before the last step. Pet Vault has to be in the membership record (or given back as a duplicate), and the trip open and linked.
async function delivered(sb, row, { noTrip = false } = {}) {
  const userId = row.claimed_user_id;
  const { data: bought, error } = await sb.from("purchases").select("id").eq("stripe_checkout_session_id", row.stripe_checkout_session_id).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!bought) return false;
  if (row.stripe_subscription_id) {
    const { data: back, error: backErr } = await sb.from("guest_refunds").select("id").eq("guest_checkout_id", row.id).limit(1);
    if (backErr) throw backErr;
    const mem = await membershipRow(sb, userId);
    if (!back?.length && mem?.stripe_subscription_id !== row.stripe_subscription_id && !rowIsActive(mem)) {
      const sub = await stripe().subscriptions.retrieve(row.stripe_subscription_id);
      if (chargingSubscriptions([sub]).length || !mem) return false;
    }
  }
  if (row.plan === "membership" || !row.trip || noTrip) return true;
  const { data: held, error: heldErr } = await sb.from("payment_cases").select("id").in("id", ["trip_held", "trip_twice"].map((k) => `${k}:${row.stripe_checkout_session_id}`)).limit(1);
  if (heldErr) throw heldErr;
  if (!row.claimed_trip_id) return false;
  const { data: trip, error: tripErr } = await sb.from("trips").select("paid").eq("id", row.claimed_trip_id).eq("user_id", userId).maybeSingle();
  if (tripErr) throw tripErr;
  return !!trip?.paid || !!held?.length;
}

// The purchase on file has to point at the trip it paid for. A link that is there already is never changed.
async function linkPurchase(sb, { sessionId, userId, tripId }) {
  const { error } = await sb.from("purchases").update({ trip_id: tripId }).eq("stripe_checkout_session_id", sessionId).eq("user_id", userId).is("trip_id", null);
  if (error) throw error;
  const { data: row, error: readErr } = await sb.from("purchases").select("user_id,trip_id").eq("stripe_checkout_session_id", sessionId).maybeSingle();
  if (readErr) throw readErr;
  if (row?.user_id !== userId || row?.trip_id !== tripId) throw new Error("the purchase on file points somewhere else");
}

const STUCK_MS = 120000;
// A claim is marked before its work is done, so two requests can't both do it. If that run was cut off, the mark stayed and the buyer had
// paid for nothing. After two minutes another request takes it over and finishes the rest. -> { already } | { busy } | the finished claim
export async function resumeClaim(sb, id, session) {
  const { data: row, error } = await sb.from("guest_checkouts").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row?.claimed_at) return { busy: true }; // released a moment ago: the next try claims it
  if (!row.claimed_user_id) return { already: true }; // it was added, and that account was deleted later
  if (row.finished_at) return { already: true };
  if (Date.now() - Date.parse(row.claimed_at) < STUCK_MS) return { busy: true };
  const { data: mine, error: takeErr } = await sb.from("guest_checkouts").update({ claimed_at: new Date().toISOString() }).eq("id", id).eq("claimed_at", row.claimed_at).select("*").maybeSingle();
  if (takeErr) throw takeErr;
  if (!mine) return { busy: true };
  return mine.progress ? finishClaim(sb, mine, mine.claimed_user_id, session) : settleOlder(sb, mine, session);
}

// Claimed by an earlier version, which didn't write down whether everything arrived. What is there now is the only evidence, and the owner may
// have deleted things since. So what was paid for is opened when it is clear that it never was, and nothing that was deleted, refunded or
// closed comes back. No money is moved and no subscription is canceled for an older purchase: a person decides that.
async function settleOlder(sb, row, session) {
  const userId = row.claimed_user_id, sessionId = row.stripe_checkout_session_id;
  const { data: bought, error } = await sb.from("purchases").select("id,trip_id").eq("stripe_checkout_session_id", sessionId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (!bought) { // that version wrote the purchase down after the trip: without it, it was cut off before it was done
    const { error: e } = await sb.from("guest_checkouts").update({ progress: {} }).eq("id", row.id);
    if (e) throw e;
    return finishClaim(sb, { ...row, progress: {} }, userId, session, { older: true });
  }
  let person = false;
  const review = async (line) => { person = true; await alertPerson(sb, "claim_review", sessionId, [line, "Nothing was changed. Decide whether it should be open."]); };
  // On file without a trip: that version only wrote a purchase down once its trip was there, so the trip was deleted later. It stays deleted.
  if (bought.trip_id) {
    const { data: trip, error: tripErr } = await sb.from("trips").select("paid").eq("id", bought.trip_id).eq("user_id", userId).maybeSingle();
    if (tripErr) throw tripErr;
    if (trip && !trip.paid && !(await returned(row))) await review("Its Travel Pass was paid for, and the trip is not open.");
  }
  if (row.stripe_subscription_id) {
    if (row.stripe_customer_id) { const { error: e } = await sb.from("stripe_customers").insert({ user_id: userId, customer_id: row.stripe_customer_id }); if (e && e.code !== "23505") throw e; } // one that is there stays
    const { charging, row: now } = await syncMembership(sb, userId, row.stripe_customer_id); // opens what is paid for now, and only that
    if (!now) await review("Its Pet Vault payment can't be found in Stripe any more.");
    if (charging > 1) await alertPerson(sb, "two_vaults", row.stripe_customer_id || row.id, [`${charging} Pet Vault subscriptions are running for one person. Cancel and refund the extra one.`]);
  }
  await settled(sb, row, userId);
  return { already: true, person };
}

async function settled(sb, row, userId) {
  const { error } = await sb.from("guest_checkouts").update({ finished_at: new Date().toISOString() }).eq("id", row.id).eq("claimed_user_id", userId);
  if (error) throw error;
  for (const k of ["claim_failed", "unfinished", "task_stuck"]) await closeCase(sb, k, row.stripe_checkout_session_id, "finished by a later try");
}

// Attach a paid guest purchase to an account, exactly once.
export async function claimGuestCheckout(sb, row, userId, session) {
  const { data: locked, error } = await sb.from("guest_checkouts").update({ claimed_user_id: userId, claimed_at: new Date().toISOString(), progress: row.progress || {} })
    .eq("id", row.id).is("claimed_at", null).select("*").maybeSingle();
  if (error) throw error;
  return locked ? finishClaim(sb, locked, userId, session) : resumeClaim(sb, row.id, session);
}

// The trip this purchase paid for. -> { tripId, person }; person = a person has to decide about it.
async function giveTrip(sb, { locked, userId, session, now }) {
  // Added by an earlier try of this same claim. If it is gone now, its owner deleted it: it isn't made again.
  if (locked.progress?.trip) {
    const { data: there, error } = await sb.from("trips").select("id,paid").eq("id", locked.progress.trip).eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (!there) return { tripId: null, person: false, noTrip: true };
    if (there.paid || locked.progress.person) return { tripId: there.id, person: !!locked.progress.person };
  }
  const key = keyForPurchase(locked.trip), { checkout_key, ...trip } = locked.trip, sessionId = locked.stripe_checkout_session_id;
  // Bought on a page that checked this trip, or on an older one that didn't? An older one is checked now. The payment stays on file either way.
  const checked = session?.metadata?.attempt_id && session.metadata?.itinerary === tripPrint({ ...trip, checkout_key: key });
  const held = checked ? null : await tripHold(sb, trip, key);
  if (held?.reason === "rules_unavailable") throw new Error("the rules couldn't be loaded");
  const r = await attachTrip(sb, { userId, trip, key, paidAt: locked.paid_at || now, sessionId, held });
  if (r.person) await alertPerson(sb, r.person, sessionId, r.person === "trip_twice" ? ["The trip was already unlocked before this payment."]
    : [`It was bought on an older page. Reason: ${held.reason}.`, "The payment is on file and the trip is not open. Refund it, or open the trip by hand."]);
  const { error: noteErr } = await sb.from("guest_checkouts").update({ progress: { ...locked.progress, trip: r.tripId, ...(r.person ? { person: true } : {}) } }).eq("id", locked.id);
  if (noteErr) throw noteErr;
  return { tripId: r.tripId, person: !!r.person };
}

// Every step can be run again safely: nothing is added twice.
async function finishClaim(sb, locked, userId, session, { older = false } = {}) {
  const now = new Date().toISOString();
  let person = false;
  try {
    const back = await returned(locked); // refunded in full before it was delivered: it goes on file, and nothing is opened for it
    // Safety net: the account is already an active member (e.g. paid as a guest anyway). On a second try the membership may be the one
    // THIS purchase started the first time. That is not a duplicate: treating it as one would cancel and refund what they just bought.
    const mem = await membershipRow(sb, userId);
    const own = !!locked.stripe_subscription_id && mem?.stripe_subscription_id === locked.stripe_subscription_id;
    const wasMember = !own && rowIsActive(mem);
    const customerId = locked.stripe_customer_id;
    if (customerId) {
      const { data: existing, error: custErr } = await sb.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
      if (custErr) throw custErr;
      // Membership lives on the new customer, so point the account at it; a pass, or a purchase by a member, keeps an existing link.
      if (!existing || (!wasMember && locked.plan !== "pass" && existing.customer_id !== customerId)) {
        const { error } = await sb.from("stripe_customers").upsert({ user_id: userId, customer_id: customerId });
        if (error) throw error;
      }
      try { await stripe().customers.update(customerId, { metadata: { user_id: userId } }); } catch {}
    }
    // A problem with the trip, or with writing the purchase down, doesn't hold up Pet Vault. The rest is tried again.
    let tripId = null, later = null, noTrip = back;
    if (locked.plan !== "membership" && locked.trip && !back) { try { ({ tripId, person, noTrip } = await giveTrip(sb, { locked, userId, session, now })); } catch (e) { later = e; } }
    const { error: pErr } = await sb.from("purchases").insert({
      user_id: userId, trip_id: tripId, kind: locked.plan, amount_cents: locked.amount_cents, currency: locked.currency || "usd",
      stripe_checkout_session_id: locked.stripe_checkout_session_id, stripe_payment_intent_id: locked.stripe_payment_intent_id,
      stripe_invoice_id: locked.stripe_invoice_id, receipt_url: await receiptFor(session || locked),
    });
    if (pErr && pErr.code !== "23505") later ||= pErr;
    if (tripId && !later) { try { await linkPurchase(sb, { sessionId: locked.stripe_checkout_session_id, userId, tripId }); } catch (e) { later = e; } }
    const consent = await sb.from("withdrawal_consents").update({ user_id: userId }).eq("guest_checkout_id", locked.id).is("user_id", null);
    if (consent.error) throw consent.error;
    if (locked.marketing_opt_in) await saveMarketingConsent(sb, userId, { optIn: true, source: marketingSourceForPlan(locked.plan) });
    // Money is never given back for an overlapping purchase while a part of it is still open.
    if (wasMember && !later && older && !back && locked.stripe_subscription_id) await alertPerson(sb, "two_vaults", customerId || locked.id, ["An older purchase was added to an account that has Pet Vault already. Nothing was refunded or canceled. Decide which payment stays."]);
    else if (wasMember && !later && !back && !older) await memberSafetyNet(sb, locked, userId, session);
    else if (!wasMember && locked.stripe_subscription_id) {
      const sub = await stripe().subscriptions.update(locked.stripe_subscription_id, { metadata: { user_id: userId } });
      const { charging } = await syncSubscription(sb, sub, userId);
      if (charging > 1) await alertPerson(sb, "two_vaults", customerId || locked.id, [`${charging} Pet Vault subscriptions are running for one person. Cancel and refund the extra one.`]);
    }
    if (later) throw later;
    if (tripId) {
      const { error: linkErr } = await sb.from("guest_checkouts").update({ claimed_trip_id: tripId }).eq("id", locked.id);
      if (linkErr) throw linkErr;
    }
    // Looked at again, from the records themselves. Only then is it finished.
    if (!(await delivered(sb, { ...locked, claimed_user_id: userId, claimed_trip_id: tripId }, { noTrip }))) throw new Error("the access isn't there yet");
    await settled(sb, locked, userId);
    return { claimed: true, tripId, plan: locked.plan, person };
  } catch (e) {
    // Open again, still marked as paid: Stripe's next message, the welcome page, the next sign-in and the hourly check all try it again.
    await sb.from("guest_checkouts").update({ claimed_user_id: null, claimed_at: null }).eq("id", locked.id).eq("claimed_user_id", userId);
    console.error("guest_claim_open", locked.id, e?.code || e?.message);
    await alertPerson(sb, "claim_failed", locked.stripe_checkout_session_id || locked.id, ["It was paid, and it is tried again automatically when the buyer signs in and every hour.", "If it isn't on their account tomorrow, add it by hand."]).catch(() => {});
    throw e;
  }
}

// Signed-in user: claim any paid guest purchases made with their email (closed the tab, etc.).
export async function claimForUser(sb, user) {
  const email = (user?.email || "").toLowerCase();
  if (!email) return [];
  const out = [];
  const seen = new Set();
  // 1) Stripe is the source of truth (works even if the webhook hasn't arrived).
  try {
    const list = await stripe().checkout.sessions.list({ customer_details: { email }, limit: 20 });
    for (const s of list.data) {
      if (!s.metadata?.guest_checkout_id || !isPaid(s)) continue;
      seen.add(s.id);
      const row = await markPaid(sb, s);
      if (!row) continue;
      if (row.finished_at || (row.claimed_at && row.claimed_user_id !== user.id)) continue;
      // One that can't be added yet stays open and never blocks the others.
      try { out.push(await (row.claimed_at ? resumeClaim(sb, row.id, s) : claimGuestCheckout(sb, row, user.id, s))); } catch { /* released and reported */ }
    }
  } catch (e) { console.error("claim list", e?.message); }
  // 2) Rows recorded by the webhook (email typed with different casing, etc.).
  const { data: rows } = await sb.from("guest_checkouts").select("*").is("claimed_at", null).is("finished_at", null).not("paid_at", "is", null).eq("email", email); // stored in lower case; compared exactly, so "_" and "%" are ordinary letters
  for (const row of rows || []) {
    if (seen.has(row.stripe_checkout_session_id)) continue;
    let s = null;
    try { s = await stripe().checkout.sessions.retrieve(row.stripe_checkout_session_id); } catch { continue; }
    if (isPaid(s) && s.metadata?.guest_checkout_id === row.id) { try { out.push(await claimGuestCheckout(sb, row, user.id, s)); } catch { /* released and reported */ } }
  }
  return out.filter((x) => x?.claimed);
}

async function logRefund(sb, row) {
  const { error } = await sb.from("guest_refunds").insert(row);
  if (error) throw error; // the refund has its own fixed number at Stripe, so the next try writes it down without refunding twice
  if (row.status !== "refunded") await alertPerson(sb, "refund_review", row.stripe_payment_intent_id || row.stripe_subscription_id || row.guest_checkout_id, [
    row.stripe_subscription_id ? (row.subscription_canceled ? "The extra subscription was canceled." : "The extra subscription could NOT be canceled. Cancel it first.") : "No subscription is involved.",
    "The refund could not be made automatically.",
  ]);
}

// A guest purchase landed on an account that is already an active member:
// - Join + Pass / Membership: cancel the duplicate subscription now and refund its first membership charge (keep the pass).
// - Travel Pass at $29.99: refund the difference to the member price.
// A refund that Stripe refuses is logged as manual_review so a person can finish it.
export async function memberSafetyNet(sb, row, userId, session) {
  const base = { guest_checkout_id: row.id, user_id: userId, plan: row.plan };
  const { data: handled, error: handledErr } = await sb.from("guest_refunds").select("id").eq("guest_checkout_id", row.id).limit(1);
  if (handledErr) throw handledErr;
  if (handled?.length) return; // decided on an earlier try
  try {
    if (row.stripe_subscription_id && (row.plan === "join" || row.plan === "membership")) {
      let canceled = false, cancelErr = null;
      try { await stripe().subscriptions.cancel(row.stripe_subscription_id, { prorate: false }); canceled = true; } catch (e) { const now = await stripe().subscriptions.retrieve(row.stripe_subscription_id); if (now.status === "canceled") canceled = true; else cancelErr = e?.message || "cancel failed"; }
      let amount = null, pi = null, refund = null, refundErr = null;
      try {
        const items = await stripe().checkout.sessions.listLineItems(session?.id || row.stripe_checkout_session_id, { limit: 10, expand: ["data.price"] });
        amount = items.data.filter((i) => i.price?.recurring).reduce((n, i) => n + (i.amount_total || 0), 0);
        const invId = row.stripe_invoice_id || (typeof session?.invoice === "string" ? session.invoice : null);
        if (invId) { const inv = await stripe().invoices.retrieve(invId); pi = typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id || null; }
        if (!pi || !amount) throw new Error("no payment to refund");
        refund = await stripe().refunds.create({ payment_intent: pi, amount, reason: "duplicate", metadata: { guest_checkout_id: row.id, why: "already_member" } }, { idempotencyKey: `dupmember_${row.id}` });
      } catch (e) { refundErr = e?.message || "refund failed"; }
      await logRefund(sb, { ...base, reason: "duplicate_membership", amount_cents: amount, stripe_payment_intent_id: pi, stripe_subscription_id: row.stripe_subscription_id, subscription_canceled: canceled, stripe_refund_id: refund?.id || null, status: refund && canceled ? "refunded" : "manual_review", error: [cancelErr, refundErr].filter(Boolean).join("; ") || null });
      return;
    }
    if (row.plan === "pass") {
      let amount = null, refund = null, err = null;
      const pi = row.stripe_payment_intent_id || (typeof session?.payment_intent === "string" ? session.payment_intent : null);
      try {
        const memberPrice = await stripe().prices.retrieve(await priceId("member_pass"));
        amount = (row.amount_cents ?? session?.amount_total ?? 0) - (memberPrice.unit_amount || 0);
        if (amount <= 0) return;
        if (!pi) throw new Error("no payment to refund");
        refund = await stripe().refunds.create({ payment_intent: pi, amount, reason: "requested_by_customer", metadata: { guest_checkout_id: row.id, why: "member_price_difference" } }, { idempotencyKey: `memberdiff_${row.id}` });
      } catch (e) { err = e?.message || "refund failed"; }
      await logRefund(sb, { ...base, reason: "member_price_difference", amount_cents: amount, stripe_payment_intent_id: pi, stripe_refund_id: refund?.id || null, status: refund ? "refunded" : "manual_review", error: err });
    }
  } catch (e) {
    console.error("member safety net", e?.code || e?.message);
    throw e; // not written down yet: tried again, with the same refund number
  }
}
