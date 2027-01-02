// Turns one paid Stripe checkout into access. The webhook, the page a buyer returns to and the payment check all call this, and it is safe to
// run any number of times for the same payment. It is only finished when the access was looked at and is there, or a person has the case.
import { stripe, syncSubscription, receiptFor, membershipRow, paymentReturned } from "./stripeServer";
import { isPaid, recordGuestPayment } from "./guestCheckout";
import { sendPurchaseConfirmation } from "./purchaseEmail";
import { alertPerson, closeCase } from "./paymentAlert";
import { tripHold } from "./tripHold";
import { endAttempt } from "./paymentPage";
import { tripPrint, whileUnchanged } from "./tripPrint";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

// Opens the trip this payment was for, and only the itinerary that was checked. -> "open" | "returned" | "person"
async function unlockTrip(sb, session, tripId, userId) {
  for (let turn = 0; turn < 4; turn++) {
    const { data: trip, error } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (trip?.paid && trip.stripe_checkout_session_id === session.id) return "open";
    if (!trip || trip.paid) {
      await alertPerson(sb, trip ? "trip_twice" : "trip_missing", session.id, [trip ? "The trip was already unlocked before this payment." : "The trip this payment was for is no longer on the account."]);
      return "person";
    }
    if (await paymentReturned(session)) return "returned"; // refunded in full before this ran: nothing is owed, and nothing is opened again
    // Changed since it was checked, or paid on a page from before trips were checked: it has to pass the same check now.
    if (session.metadata?.itinerary !== tripPrint(trip)) {
      const held = await tripHold(sb, trip, trip.checkout_key);
      if (held?.reason === "rules_unavailable") throw new Error("the rules couldn't be loaded");
      if (held) {
        await alertPerson(sb, "trip_held", session.id, [`The trip was changed after the payment page was made, or the page was an old one. Reason: ${held.reason}.`, "The payment is on file and the trip is not open. Refund it, or open the trip by hand."]);
        return "person";
      }
    }
    const { data: done, error: payErr } = await whileUnchanged(sb.from("trips").update({ paid: true, paid_at: new Date().toISOString(), stripe_checkout_session_id: session.id }).eq("id", tripId).eq("user_id", userId).eq("paid", false), trip).select("id");
    if (payErr) throw payErr;
    if (done?.length) return "open";
  }
  throw new Error("the trip kept changing while it was being opened");
}

async function recordPurchase(sb, o) {
  const { error } = await sb.from("purchases").insert({
    user_id: o.metadata.user_id, trip_id: o.metadata.trip_id || null, kind: o.metadata.plan || "membership",
    amount_cents: typeof o.amount_total === "number" ? o.amount_total : null, currency: o.currency || "usd",
    stripe_checkout_session_id: o.id, stripe_payment_intent_id: idOf(o.payment_intent),
    stripe_invoice_id: idOf(o.invoice), receipt_url: await receiptFor(o),
  });
  if (error?.code === "23503") { const { error: again } = await sb.from("purchases").insert({ user_id: o.metadata.user_id, trip_id: null, kind: o.metadata.plan || "membership", amount_cents: o.amount_total ?? null, currency: o.currency || "usd", stripe_checkout_session_id: o.id, stripe_payment_intent_id: idOf(o.payment_intent), stripe_invoice_id: idOf(o.invoice) }); if (!again || again.code === "23505") return; throw again; } // the trip is gone: the payment is still on file
  if (error && error.code !== "23505") throw error;
}

// -> { paid: false } | { paid: true, state: "done" | "busy" | "person" }
// busy = another request is finishing this same purchase right now; ask again shortly. person = a person has it now.
export async function fulfilSession(sb, session) {
  if (!isPaid(session)) return { paid: false };
  const attempt = session.metadata?.attempt_id || null;
  if (session.metadata?.guest_checkout_id && !session.metadata?.user_id) {
    const r = await recordGuestPayment(sb, session);
    await sendPurchaseConfirmation(sb, session);
    if (attempt) await endAttempt(sb, attempt, "paid"); // on file from here on: a second purchase is refused because it is paid
    return { paid: true, state: r?.busy ? "busy" : r?.person ? "person" : "done" };
  }
  const userId = session.metadata?.user_id, tripId = session.metadata?.trip_id;
  if (!userId) return { paid: true, state: "done" }; // not one of ours
  await recordPurchase(sb, session); // first: whatever happens next, the payment is on file. It is not proof of access.
  let state = "done";
  if (tripId && (await unlockTrip(sb, session, tripId, userId)) === "person") state = "person";
  if (session.mode === "subscription" && session.subscription) {
    const { charging } = await syncSubscription(sb, await stripe().subscriptions.retrieve(idOf(session.subscription)), userId);
    if (charging > 1) await alertPerson(sb, "two_vaults", idOf(session.customer) || session.id, [`${charging} Pet Vault subscriptions are running for one person. Cancel and refund the extra one.`]);
    if (!(await membershipRow(sb, userId))) throw new Error("the membership isn't there after it was saved");
  }
  await sendPurchaseConfirmation(sb, session);
  if (attempt) await endAttempt(sb, attempt, "paid"); // last: until now nobody could start another purchase for this person
  if (state === "done") { await closeCase(sb, "claim_failed", session.id, "finished by a later try"); await closeCase(sb, "task_stuck", session.id, "finished by a later try"); }
  return { paid: true, state };
}
