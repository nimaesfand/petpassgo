import { NextResponse } from "next/server";
import { stripe, serviceClient, syncSubscription, userIdForCustomer } from "@/lib/stripeServer";
import { fulfilSession } from "@/lib/fulfil";
import { alertPerson } from "@/lib/paymentAlert";
import { refundLine } from "@/lib/billingRules";

export const dynamic = "force-dynamic";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

async function recordRenewal(sb, inv) {
  if (inv.billing_reason !== "subscription_cycle") return;
  const userId = await userIdForCustomer(sb, idOf(inv.customer));
  if (!userId) return;
  const { error } = await sb.from("purchases").insert({ user_id: userId, kind: "membership_renewal", amount_cents: inv.amount_paid ?? null, currency: inv.currency || "usd", stripe_invoice_id: inv.id, receipt_url: inv.hosted_invoice_url || null });
  if (error && error.code !== "23505") throw error;
}

const invoiceSubscription = (o) => idOf(o.subscription || o.parent?.subscription_details?.subscription);

async function handle(sb, type, o) {
  switch (type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const r = await fulfilSession(sb, o);
      if (r.busy) throw new Error("this purchase is still being finished"); // Stripe asks again, and then it is checked
      return;
    }
    // The message only says "look again": what is stored always comes from the subscription as it is now.
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(sb, o);
      return;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const sub = invoiceSubscription(o);
      if (sub) await syncSubscription(sb, await stripe().subscriptions.retrieve(sub));
      if (type === "invoice.paid") await recordRenewal(sb, o);
      return;
    }
    // What a refund or dispute does to access is not decided, so nothing is taken away here: a person is told and decides.
    case "charge.refunded": {
      const pi = idOf(o.payment_intent);
      if (pi) {
        const { data: ours } = await sb.from("guest_refunds").select("id").eq("stripe_payment_intent_id", pi).eq("status", "refunded").limit(1);
        if (ours?.length) return; // our own refund of a duplicate, already on file
      }
      await alertPerson("refunded", o.id, [refundLine(o), "The customer's access was not changed. Decide whether it should be, and cancel the subscription in Stripe if it should stop."]);
      return;
    }
    case "charge.dispute.created":
      await alertPerson("disputed", idOf(o.charge) || o.id, ["Answer it in Stripe before its deadline. The customer's access was not changed."]);
      return;
  }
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
  // Marked as done only AFTER the work is done. If this run is cut off halfway, Stripe's next try does the rest.
  const seen = await sb.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seen.data) return NextResponse.json({ received: true });
  try {
    await handle(sb, event.type, event.data.object);
  } catch (e) {
    console.error("stripe webhook", event.type, e?.message);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }
  const logged = await sb.from("stripe_events").insert({ id: event.id, event_type: event.type });
  if (logged.error && logged.error.code !== "23505") console.error("stripe event log", logged.error.message);
  return NextResponse.json({ received: true });
}
