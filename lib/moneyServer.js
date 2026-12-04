// Stage 1 money helpers (server only): renewal consent records, duplicate and
// self-serve refunds, refund state on trips, and the money emails.
import { stripe, priceId } from "./stripeServer.js";
import { sendResendEmail } from "./serverEmail.js";
import { SITE_URL } from "./site.js";
import { RENEWAL_TERMS, RENEWAL_TERMS_VERSION } from "./renewalTerms.js";
import { tripLabel, pacificToday } from "./tripEligibility.js";
import { fmtTripDate } from "./tripAccess.js";

const SUBSCRIPTION_PLANS = new Set(["join", "membership"]);
export const startsPetVault = (plan) => SUBSCRIPTION_PLANS.has(plan);

// ---- California renewal consent (17602(a)(6)) ----------------------------------------

// Stored after Stripe gives us the session id. Throws if it can't be stored:
// the caller then expires the session, so no one pays without a kept record.
export async function recordRenewalConsent(sb, { req, userId = null, guestCheckoutId = null, email = null, plan, sessionId }) {
  const h = req.headers;
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim().slice(0, 64) || null;
  const { error } = await sb.from("renewal_consents").insert({
    user_id: userId, guest_checkout_id: guestCheckoutId, email: email ? String(email).toLowerCase().slice(0, 254) : null,
    plan, terms_version: RENEWAL_TERMS_VERSION, terms_text: RENEWAL_TERMS,
    ip, user_agent: (h.get("user-agent") || "").slice(0, 300) || null, stripe_checkout_session_id: sessionId,
  });
  if (error) throw new Error(`renewal consent not stored: ${error.message}`);
}

export async function expireQuietly(sessionId) {
  try { await stripe().checkout.sessions.expire(sessionId); } catch {}
}

// One payment per trip: any other open checkout for this trip is closed (B1.2).
export async function expireOtherOpenSessions(customer, tripId, keepId) {
  if (!customer || !tripId) return;
  try {
    const list = await stripe().checkout.sessions.list({ customer, status: "open", limit: 20 });
    for (const s of list.data) if (s.id !== keepId && s.metadata?.trip_id === tripId) await expireQuietly(s.id);
  } catch (e) { console.error("expire_open_sessions", e?.message); }
}

// ---- What was paid, and how much of it is the Travel Pass ------------------------------

async function invoicePaymentIntent(invoiceId) {
  if (!invoiceId) return null;
  const inv = await stripe().invoices.retrieve(invoiceId);
  return typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id || null;
}

// The Travel Pass part of a checkout: the whole payment for a pass alone, the
// one-time line for Pet Vault + Travel Pass.
async function passAmount(session) {
  if (session.mode === "payment") return typeof session.amount_total === "number" ? session.amount_total : null;
  const items = await stripe().checkout.sessions.listLineItems(session.id, { limit: 10, expand: ["data.price"] });
  return items.data.filter((i) => !i.price?.recurring).reduce((n, i) => n + (i.amount_total || 0), 0) || null;
}

async function paymentIntentFor(session) {
  const pi = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (pi) return pi;
  const inv = typeof session.invoice === "string" ? session.invoice : session.invoice?.id;
  return invoicePaymentIntent(inv);
}

async function emailFor(sb, session, userId) {
  let to = String(session?.customer_details?.email || session?.customer_email || "").trim().toLowerCase();
  if (!to && userId) {
    const { data } = await sb.auth.admin.getUserById(userId);
    to = String(data?.user?.email || "").trim().toLowerCase();
  }
  return to || null;
}

async function sendMoneyEmail(to, subject, lines, kind) {
  if (!to || !process.env.RESEND_API_KEY || !process.env.REMINDER_FROM_EMAIL) { console.error("money_email_not_sent", { kind }); return; }
  await sendResendEmail({ to, subject, text: [...lines, "", "Questions? Just reply to this email.", "", "— PetPassGo"].join("\n"), kind });
}

// ---- Duplicate payment (B1.2, B1.4): always refunded, with an email ---------------------

// A second checkout for a trip that's already paid. A second Pet Vault subscription
// started with it is cancelled and its whole first charge refunded.
export async function refundDuplicate(sb, session, { userId, trip, keepSubscription = false }) {
  const meta = { why: "duplicate_trip_payment", checkout_session: session.id, trip_id: trip?.id || "" };
  let amount = null;
  if (!keepSubscription && session.mode === "subscription" && session.subscription) {
    const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
    try { await stripe().subscriptions.cancel(subId, { prorate: false, cancellation_details: { comment: "duplicate" } }); } catch (e) { console.error("dup_cancel_sub", e?.message); }
    amount = typeof session.amount_total === "number" ? session.amount_total : null;
  } else {
    amount = await passAmount(session);
  }
  const pi = await paymentIntentFor(session);
  if (!pi) throw new Error("duplicate payment: no payment intent");
  await stripe().refunds.create({ payment_intent: pi, ...(amount ? { amount } : {}), reason: "duplicate", metadata: meta }, { idempotencyKey: `dup_${session.id}` });
  const to = await emailFor(sb, session, userId);
  await sendMoneyEmail(to, "We refunded a duplicate payment", [
    keepSubscription
      ? `This trip${trip ? ` (${tripLabel(trip)})` : ""} already had a Travel Pass, so we refunded the second Travel Pass in full. Pet Vault stays active.`
      : `You paid twice for the same trip${trip ? ` (${tripLabel(trip)})` : ""}. Your Travel Pass is already active, so we refunded the second payment in full.`,
    "",
    "Refunds usually show on your card in 5 to 10 business days.",
    `Your trip: ${SITE_URL}/account`,
  ], "duplicate_refund");
}

// ---- Refund state on the trip (bug 5) -----------------------------------------------

// Mark a trip refunded once. A new Travel Pass later clears it again.
export async function markTripRefunded(sb, tripId, reason) {
  const { data, error } = await sb.from("trips")
    .update({ paid: false, refunded_at: new Date().toISOString(), refund_reason: reason })
    .eq("id", tripId).is("refunded_at", null).select("id").maybeSingle();
  if (error) throw error;
  return !!data;
}

// Webhook charge.refunded: a refund made anywhere (Stripe dashboard included) updates the trip
// once the Travel Pass part is refunded. A refund of only the Pet Vault month leaves the trip alone.
export async function onChargeRefunded(sb, charge) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  const inv = typeof charge.invoice === "string" ? charge.invoice : charge.invoice?.id;
  let buy = null;
  if (pi) ({ data: buy } = await sb.from("purchases").select("*").eq("stripe_payment_intent_id", pi).not("trip_id", "is", null).limit(1).maybeSingle());
  if (!buy && inv) ({ data: buy } = await sb.from("purchases").select("*").eq("stripe_invoice_id", inv).not("trip_id", "is", null).limit(1).maybeSingle());
  if (!buy?.trip_id) return;
  const { data: trip } = await sb.from("trips").select("id,stripe_checkout_session_id,refunded_at").eq("id", buy.trip_id).maybeSingle();
  // Only the payment that unlocked the trip changes it (a refunded duplicate doesn't).
  if (!trip || trip.refunded_at || trip.stripe_checkout_session_id !== buy.stripe_checkout_session_id) return;
  let passCents = buy.amount_cents;
  if (buy.kind === "join") {
    try { passCents = (await stripe().prices.retrieve(await priceId("member_pass"))).unit_amount; } catch { passCents = 1499; }
  }
  if (!passCents || (charge.amount_refunded || 0) < passCents) return;
  await markTripRefunded(sb, trip.id, "stripe");
}

// ---- Self-serve refund (B1.5, C2, C5, D2; tests 11, 12, 12a) ----------------------------

// What counts as Travel Pass-specific preparation already done on this trip.
// The DOT Service Animal and Relief forms never count, nor does opening or downloading anything.
export async function prepFound(sb, trip) {
  const found = [];
  const { data: rows } = await sb.from("trip_requirement_status").select("requirement_id,completed").eq("trip_id", trip.id).eq("completed", true);
  const ids = (rows || []).map((r) => r.requirement_id).filter(Boolean);
  if (ids.length) {
    const { data: reqs } = await sb.from("airline_requirements").select("id,title").in("id", ids);
    for (const r of reqs || []) if (!/^DOT /i.test(r.title || "")) found.push(`Marked done: ${r.title}`);
  }
  if (!found.length && trip.pass_prep_started_at) {
    found.push(`A Travel Pass step was marked done on ${new Date(trip.pass_prep_started_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" })}. Undoing it later doesn't change this.`);
  }
  return found;
}

// { refundable, why, found } for a paid trip the user owns.
export async function refundStatus(sb, trip) {
  if (!trip?.paid || trip.free_trip) return { refundable: false, why: "not_paid", found: [] };
  if (trip.refunded_at) return { refundable: false, why: "refunded", found: [] };
  if (!trip.travel_date || String(trip.travel_date) <= pacificToday()) return { refundable: false, why: "departed", found: [] };
  const found = await prepFound(sb, trip);
  if (found.length) return { refundable: false, why: "prep_started", found };
  return { refundable: true, why: "ok", found: [] };
}

export async function refundTripPass(sb, trip, userId) {
  const { data: buy } = await sb.from("purchases").select("*").eq("trip_id", trip.id)
    .eq("stripe_checkout_session_id", trip.stripe_checkout_session_id || "").limit(1).maybeSingle();
  if (!buy) return { ok: false, error: "We couldn't find the payment for this trip. Email support@petpassgo.com and we'll sort it out." };
  const session = await stripe().checkout.sessions.retrieve(buy.stripe_checkout_session_id);
  const pi = buy.stripe_payment_intent_id || (await paymentIntentFor(session));
  const amount = await passAmount(session);
  if (!pi || !amount) return { ok: false, error: "We couldn't find the payment for this trip. Email support@petpassgo.com and we'll sort it out." };
  // Mark first so a step marked done after this moment can't race a second request.
  if (!(await markTripRefunded(sb, trip.id, "self_serve"))) return { ok: false, error: "This Travel Pass was already refunded." };
  try {
    await stripe().refunds.create({ payment_intent: pi, amount, reason: "requested_by_customer", metadata: { trip_id: trip.id, why: "self_serve_before_prep" } }, { idempotencyKey: `trip_refund_${trip.id}_${buy.stripe_checkout_session_id}` });
  } catch (e) {
    await sb.from("trips").update({ paid: true, refunded_at: null, refund_reason: null }).eq("id", trip.id);
    console.error("self_refund", e?.message);
    return { ok: false, error: "The refund didn't go through. Please try again, or email support@petpassgo.com." };
  }
  const to = await emailFor(sb, session, userId);
  await sendMoneyEmail(to, "Your Travel Pass refund", [
    `We refunded your Travel Pass for ${tripLabel(trip)}: $${(amount / 100).toFixed(2)} USD.`,
    "",
    session.mode === "subscription" ? "Pet Vault stays active. You can cancel it anytime in your account." : "",
    "Refunds usually show on your card in 5 to 10 business days.",
    `Your account: ${SITE_URL}/account`,
  ].filter((l, i, a) => l !== "" || a[i - 1] !== ""), "self_refund");
  return { ok: true, amount };
}

// ---- Cancel confirmation (17602; test 9e) and price-change notice (17602(g)(2); test 9d) ----

export async function sendCancelConfirmation(sb, sub, userId) {
  const end = sub.current_period_end || sub.items?.data?.[0]?.current_period_end;
  const endText = end ? new Date(end * 1000).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" }) : null;
  const to = await emailFor(sb, null, userId);
  await sendMoneyEmail(to, "Your Pet Vault is cancelled", [
    "You cancelled Pet Vault. You won't be charged again.",
    endText ? `You keep access until ${endText}.` : "Your access has ended.",
    "",
    `Changed your mind? Start Pet Vault again anytime: ${SITE_URL}/account?tab=billing`,
  ], "membership_cancelled");
}

// Not sent automatically. Only for a price change Nima decides on; refuses dates outside 7-30 days.
export function priceChangeNotice({ oldPrice, newPrice, effectiveDate }) {
  const days = Math.round((new Date(`${effectiveDate}T12:00:00Z`) - new Date(`${pacificToday()}T12:00:00Z`)) / 864e5);
  if (!(days >= 7 && days <= 30)) throw new Error("A price-change notice must go out 7 to 30 days before the change.");
  return {
    subject: "Pet Vault's price is changing",
    text: [
      `Pet Vault's monthly price changes from ${oldPrice} to ${newPrice} USD on ${fmtTripDate(effectiveDate)}.`,
      "Nothing changes before then. Pet Vault keeps renewing every month until you cancel.",
      "",
      `Don't want to continue? Cancel online anytime before ${fmtTripDate(effectiveDate)}: ${SITE_URL}/account?tab=billing`,
      "",
      "— PetPassGo",
    ].join("\n"),
  };
}
