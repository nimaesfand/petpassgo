// Turns one paid Stripe checkout into access. The webhook, the page a buyer returns to and the daily check all call this, and it is
// safe to run any number of times for the same payment: each step checks what is already there.
import { stripe, syncSubscription, receiptFor } from "./stripeServer";
import { isPaid, recordGuestPayment } from "./guestCheckout";
import { sendPurchaseConfirmation } from "./purchaseEmail";
import { alertPerson } from "./paymentAlert";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

async function unlockTrip(sb, session, tripId, userId) {
  const { data: done, error } = await sb.from("trips")
    .update({ paid: true, paid_at: new Date().toISOString(), stripe_checkout_session_id: session.id })
    .eq("id", tripId).eq("user_id", userId).eq("paid", false).select("id");
  if (error) throw error;
  if (done?.length) return;
  const { data: trip, error: readErr } = await sb.from("trips").select("id,paid,stripe_checkout_session_id").eq("id", tripId).eq("user_id", userId).maybeSingle();
  if (readErr) throw readErr;
  if (trip?.paid && trip.stripe_checkout_session_id === session.id) return;
  await alertPerson(trip ? "trip_twice" : "trip_missing", session.id, [trip ? "The trip was already unlocked before this payment." : "The trip this payment was for is no longer on the account."]);
}

async function recordPurchase(sb, o) {
  const { error } = await sb.from("purchases").insert({
    user_id: o.metadata.user_id, trip_id: o.metadata.trip_id || null, kind: o.metadata.plan || "membership",
    amount_cents: typeof o.amount_total === "number" ? o.amount_total : null, currency: o.currency || "usd",
    stripe_checkout_session_id: o.id, stripe_payment_intent_id: idOf(o.payment_intent),
    stripe_invoice_id: idOf(o.invoice), receipt_url: await receiptFor(o),
  });
  if (error && error.code !== "23505") throw error;
}

// -> { paid: false } | { paid: true, busy: bool }. busy = another request is finishing this same purchase right now; ask again shortly.
export async function fulfilSession(sb, session) {
  if (!isPaid(session)) return { paid: false };
  if (session.metadata?.guest_checkout_id && !session.metadata?.user_id) {
    const r = await recordGuestPayment(sb, session);
    await sendPurchaseConfirmation(sb, session);
    return { paid: true, busy: !!r?.busy };
  }
  const userId = session.metadata?.user_id, tripId = session.metadata?.trip_id;
  if (!userId) return { paid: true, busy: false }; // not one of ours
  if (tripId) await unlockTrip(sb, session, tripId, userId);
  if (session.mode === "subscription" && session.subscription) {
    const { charging } = await syncSubscription(sb, await stripe().subscriptions.retrieve(idOf(session.subscription)), userId);
    if (charging > 1) await alertPerson("two_vaults", idOf(session.customer) || session.id, [`${charging} Pet Vault subscriptions are running for one person. Cancel and refund the extra one.`]);
  }
  await recordPurchase(sb, session); // last: a purchase on file means the access was given
  await sendPurchaseConfirmation(sb, session);
  return { paid: true, busy: false };
}
