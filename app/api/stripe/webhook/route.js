import { NextResponse } from "next/server";
import { stripe, serviceClient, syncSubscription, userIdForCustomer } from "@/lib/stripeServer";
import { recordGuestPayment } from "@/lib/guestCheckout";
import { sendPurchaseConfirmation } from "@/lib/purchaseEmail";
import { onChargeRefunded, refundDuplicate, sendCancelConfirmation } from "@/lib/moneyServer";

export const dynamic = "force-dynamic";

async function recordPurchase(sb, o, kindHint) {
  if (!o?.metadata?.user_id) return;
  const kind = kindHint || o.metadata.plan || "membership";
  let receipt = null;
  try {
    if (o.payment_intent) { const pi = await stripe().paymentIntents.retrieve(o.payment_intent, { expand: ["latest_charge"] }); receipt = pi.latest_charge?.receipt_url || null; }
    if (!receipt && o.invoice) { const inv = await stripe().invoices.retrieve(o.invoice); receipt = inv.hosted_invoice_url || null; }
  } catch {}
  const { error } = await sb.from("purchases").insert({
    user_id: o.metadata.user_id, trip_id: o.metadata.trip_id || null, kind,
    amount_cents: typeof o.amount_total === "number" ? o.amount_total : null, currency: o.currency || "usd",
    stripe_checkout_session_id: o.id, stripe_payment_intent_id: typeof o.payment_intent === "string" ? o.payment_intent : null,
    stripe_invoice_id: typeof o.invoice === "string" ? o.invoice : null, receipt_url: receipt,
  });
  if (error && error.code !== "23505") throw error;
}

async function recordRenewal(sb, inv) {
  if (inv.billing_reason !== "subscription_cycle") return;
  const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer?.id;
  const userId = await userIdForCustomer(sb, customerId);
  if (!userId) return;
  const { error } = await sb.from("purchases").insert({ user_id: userId, kind: "membership_renewal", amount_cents: inv.amount_paid ?? null, currency: inv.currency || "usd", stripe_invoice_id: inv.id, receipt_url: inv.hosted_invoice_url || null });
  if (error && error.code !== "23505") throw error;
}

export async function POST(req) {
  const sig = req.headers.get("stripe-signature");
  const raw = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(raw, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  const sb = serviceClient();
  const o = event.data.object;
  let recorded = false;
  const logged = await sb.from("stripe_events").insert({ id: event.id, event_type: event.type });
  if (logged.error?.code === "23505") return NextResponse.json({ received: true });
  if (!logged.error) recorded = true;
  else if (!/stripe_events|schema cache|PGRST205|relation/i.test(logged.error.message || "")) {
    console.error("stripe event log", logged.error.message);
  }
  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        if (o.payment_status !== "paid" && o.payment_status !== "no_payment_required") break;
        if (o.metadata?.guest_checkout_id && !o.metadata?.user_id) {
          await recordGuestPayment(sb, o);
          await sendPurchaseConfirmation(sb, o);
          break;
        }
        const tripId = o.metadata?.trip_id;
        const userId = o.metadata?.user_id;
        if (tripId && userId) {
          // One payment per trip (B1.2): only an unpaid trip is marked; a refund earlier is cleared.
          const { data: marked, error } = await sb.from("trips")
            .update({ paid: true, paid_at: new Date().toISOString(), stripe_checkout_session_id: o.id, refunded_at: null, refund_reason: null })
            .eq("id", tripId).eq("user_id", userId).eq("paid", false).select("id").maybeSingle();
          if (error) throw error;
          if (!marked) {
            const { data: trip } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", userId).maybeSingle();
            if (trip?.paid && trip.stripe_checkout_session_id !== o.id) {
              // Already paid by another checkout: record this payment, then refund it in full.
              await recordPurchase(sb, o);
              await refundDuplicate(sb, o, { userId, trip });
              break;
            }
          }
        }
        await recordPurchase(sb, o);
        if (o.mode === "subscription" && o.subscription) {
          await syncSubscription(sb, await stripe().subscriptions.retrieve(o.subscription));
        }
        await sendPurchaseConfirmation(sb, o);
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        await syncSubscription(sb, o);
        // Cancel confirmation with the end date (17602; test 9e). Not for a duplicate we cancelled.
        const prev = event.data.previous_attributes || {};
        const turnedOff = event.type === "customer.subscription.updated" && o.cancel_at_period_end === true && prev.cancel_at_period_end === false;
        const endedNow = event.type === "customer.subscription.deleted" && !o.cancel_at_period_end && o.cancellation_details?.reason === "cancellation_requested" && o.cancellation_details?.comment !== "duplicate";
        if (turnedOff || endedNow) {
          const userId = o.metadata?.user_id || (await userIdForCustomer(sb, typeof o.customer === "string" ? o.customer : o.customer?.id));
          if (userId) await sendCancelConfirmation(sb, o, userId);
        }
        break;
      }
      case "charge.refunded":
        await onChargeRefunded(sb, o);
        break;
      case "invoice.paid":
        await recordRenewal(sb, o);
        break;
      case "invoice.payment_failed": {
        const subId = o.subscription || o.parent?.subscription_details?.subscription;
        if (subId) await syncSubscription(sb, await stripe().subscriptions.retrieve(subId));
        break;
      }
    }
  } catch (e) {
    if (recorded) await sb.from("stripe_events").delete().eq("id", event.id);
    console.error("stripe webhook", event.type, e?.message);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
