import { NextResponse } from "next/server";
import { priceId, siteUrl, serviceClient, isMember, stripe } from "@/lib/stripeServer";
import { paymentMethods } from "@/lib/paymentMethods";
import { cleanTrip } from "@/lib/cleanTrip";
import { isPaid, paidAndWaiting, userIdByEmail } from "@/lib/guestCheckout";
import { sendResendEmail } from "@/lib/serverEmail";
import { SITE_URL } from "@/lib/site";
import { routeAllowed } from "@/lib/airports";
import { consentAccepted, WITHDRAWAL_BLOCKED } from "@/lib/withdrawal";
import { needsWithdrawalConsent } from "@/lib/geo";
import { tripHold } from "@/lib/tripHold";
import { checkoutKeyFromAnswers } from "@/lib/checkoutKey";
import { consentMetadata, recordWithdrawalConsent } from "@/lib/withdrawalRecord";
import { openPaymentPage } from "@/lib/paymentPage";
import { fulfilSession } from "@/lib/fulfil";
import { POLICY_VERSION } from "@/lib/purchasePolicy";
import { tripPrint } from "@/lib/tripPrint";

export const dynamic = "force-dynamic";

// Pay-first checkout for signed-out visitors. Stripe collects email, name and card;
// the account is created afterwards on /welcome. plan: "pass" | "join" | "membership".
export async function POST(req) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("guest checkout", e?.message);
    return NextResponse.json({ error: "Checkout isn't available right now. Please try again in a little while or email support@petpassgo.com." }, { status: 503 });
  }
}

const NAME_FIELDS = [
  { key: "first_name", label: { type: "custom", custom: "First name" }, type: "text", text: { minimum_length: 1, maximum_length: 50 } },
  { key: "last_name", label: { type: "custom", custom: "Last name" }, type: "text", text: { minimum_length: 1, maximum_length: 50 } },
];

async function handle(req) {
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  // The standalone $29.99 pass is retired: a Travel Pass comes with Pet Vault.
  const plan = body?.plan === "pass" ? "join" : body?.plan;
  if (!["join", "membership"].includes(plan)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
  // The 14-day withdrawal waiver only applies to EU/EEA/UK/Swiss buyers.
  const euUk = needsWithdrawalConsent(req);
  if (euUk && !consentAccepted(body)) return NextResponse.json({ error: WITHDRAWAL_BLOCKED }, { status: 400 });
  const trip = plan === "membership" ? null : cleanTrip(body?.trip);
  if (plan !== "membership" && !trip) return NextResponse.json({ error: "Please finish your trip details first." }, { status: 400 });
  if (trip && !routeAllowed(trip.origin, trip.destination)) return NextResponse.json({ error: "Trips are in the United States, Canada, and Mexico." }, { status: 400 });
  const attribution = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "ttclid"]) {
    const v = body?.attribution?.[k];
    if (typeof v === "string" && v) attribution[k] = v.slice(0, 200);
  }
  const cancelPath = typeof body?.cancel_path === "string" && /^\/(?!\/)[\w\-\/?=&.%]*$/.test(body.cancel_path) ? body.cancel_path.slice(0, 200) : "/";

  const email = String(body?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return NextResponse.json({ error: "Please enter a valid email." }, { status: 400 });

  const sb = serviceClient();
  // Per-IP limit on the email check (it reveals whether an account exists).
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const { data: allowed, error: rlErr } = await sb.rpc("rate_limit_hit", { p_key: `guest_checkout:${ip}`, p_limit: 15, p_window_seconds: 600 });
  if (rlErr) throw rlErr;
  if (!allowed) return NextResponse.json({ error: "Too many tries. Please wait a few minutes and try again." }, { status: 429 });

  // Asked now, and again once this email's one payment page is reserved.
  const key = trip ? checkoutKeyFromAnswers(body.trip) : null;
  const look = async () => {
    // Already has an account? Log in instead (members get the member price; no second membership).
    const uid = await userIdByEmail(sb, email);
    if (uid) return { status: 200, body: { action: "login", member: await isMember(sb, uid) } };
    // Paid already, but no password yet: never a second payment. The link to finish goes to that inbox only, never to this page.
    const waiting = await paidAndWaiting(sb, email);
    if (waiting) return paidAlready(waiting);
    const held = trip ? await tripHold(sb, trip, key) : null;
    return held ? { status: 409, body: { error: held.message, reason: held.reason, held: true } } : null;
  };
  const paidAlready = async (waiting) => {
    const sent = process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL ? await sendResendEmail({
      to: email, kind: "finish_purchase", idempotencyKey: `finish-${waiting.id}-${new Date().toISOString().slice(0, 13)}`, subject: "Finish setting up your PetPassGo account",
      text: ["Hi,", "", "Your payment went through. All that's left is a password:", `${SITE_URL}/welcome?session_id=${waiting.stripe_checkout_session_id}`, "", "Questions? Just reply to this email.", "", "PetPassGo"].join("\n"),
    }) : null;
    return { status: 409, body: { error: sent?.ok ? "You've already paid with this email. We just sent you a link to finish setting up your account." : "You've already paid with this email. Create your account with the same email and your purchase will be there, or email support@petpassgo.com.", state: "paid" } };
  };
  const first = await look();
  if (first) return NextResponse.json(first.body, { status: first.status });

  const consent = euUk ? await recordWithdrawalConsent(sb, { email, plan, guestCheckoutId: null }) : null;
  const base = siteUrl(req);
  const itinerary = trip ? tripPrint({ ...trip, checkout_key: key }) : null;
  // The guest purchase carries the reservation's own number, so it is made once however often this is asked.
  const meta = { guest: "1", guest_checkout_id: "{ATTEMPT}", attempt_id: "{ATTEMPT}", policy: POLICY_VERSION, plan, ...(itinerary ? { itinerary } : {}), ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) };
  const params = {
    metadata: meta,
    client_reference_id: "{ATTEMPT}",
    customer_email: email,
    custom_fields: NAME_FIELDS,
    success_url: `${base}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${cancelPath}`,
    ...(await paymentMethods(stripe())),
    adaptive_pricing: { enabled: false }, // the price and the renewal text say US dollars, so that is what is charged
  };
  if (plan === "pass") {
    Object.assign(params, {
      mode: "payment",
      customer_creation: "always",
      line_items: [{ price: await priceId("pass"), quantity: 1 }],
      payment_intent_data: { metadata: meta, setup_future_usage: "on_session" },
      payment_method_data: { allow_redisplay: "always" },
    });
  } else {
    const items = [{ price: await priceId("membership"), quantity: 1 }];
    if (plan === "join") items.push({ price: await priceId("member_pass"), quantity: 1 });
    Object.assign(params, {
      mode: "subscription",
      line_items: items,
      subscription_data: { metadata: { guest_checkout_id: "{ATTEMPT}", policy: POLICY_VERSION, renew_consent_at: new Date().toISOString(), renew_terms: "6.99 USD monthly until canceled", ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) } },
      custom_text: { submit: { message: "Pet Vault renews at $6.99 USD a month until you cancel. Cancel anytime in your PetPassGo account." } },
      payment_method_data: { allow_redisplay: "always" },
    });
  }
  const r = await openPaymentPage(sb, {
    who: { email }, want: { plan, itinerary }, build: params, check: look,
    order: { trip: trip && { ...trip, checkout_key: key }, attribution, marketing_opt_in: body?.marketing_opt_in === true, consent_id: consent?.id || null },
    // Another tab can ask while a reservation is open, for something else. Only what was saved with the reservation is written down here:
    // that is what its payment page charges for.
    onReserved: async (a) => {
      const order = a.payload;
      if (!order) throw new Error("a guest reservation without its order");
      const { error } = await sb.from("guest_checkouts").insert({ id: a.id, plan: a.plan, trip: order.trip, attribution: order.attribution, marketing_opt_in: order.marketing_opt_in === true });
      if (error && error.code !== "23505") throw error;
      if (order.consent_id) { const { error: link } = await sb.from("withdrawal_consents").update({ guest_checkout_id: a.id }).eq("id", order.consent_id).is("guest_checkout_id", null); if (link) throw link; }
    },
  });
  if (r.refused) return NextResponse.json(r.refused.body, { status: r.refused.status });
  if (r.busy) return NextResponse.json({ error: "Your payment page is being prepared. Please try again in a few seconds.", state: "busy" }, { status: 409 });
  if (r.finished) {
    if (isPaid(r.finished)) await fulfilSession(sb, r.finished).catch((e) => console.error("guest finish", e?.message));
    const done = await look();
    return NextResponse.json(done?.body || { error: "Your payment is still going through. You don't need to pay again. Questions: support@petpassgo.com.", state: "pending" }, { status: done?.status || 409 });
  }
  return NextResponse.json({ action: "checkout", url: r.url });
}
