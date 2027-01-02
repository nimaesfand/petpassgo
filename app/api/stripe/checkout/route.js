import { NextResponse } from "next/server";
import { priceId, userFromReq, membershipRow, subscriptionsFor, syncMembership, customerFor, siteUrl, serviceClient, stripe } from "@/lib/stripeServer";
import { paymentMethods } from "@/lib/paymentMethods";
import { chargingSubscriptions, rowIsActive, vaultState } from "@/lib/billingRules";
import { openPaymentPage } from "@/lib/paymentPage";
import { fulfilSession } from "@/lib/fulfil";
import { isPaid } from "@/lib/guestCheckout";
import { POLICY_VERSION } from "@/lib/purchasePolicy";
import { tripPrint } from "@/lib/tripPrint";
import { consentAccepted, WITHDRAWAL_BLOCKED } from "@/lib/withdrawal";
import { needsWithdrawalConsent } from "@/lib/geo";
import { tripHold } from "@/lib/tripHold";
import { consentMetadata, recordWithdrawalConsent } from "@/lib/withdrawalRecord";
import { saveMarketingConsent } from "@/lib/marketingServer";
import { marketingSourceForPlan } from "@/lib/marketing";

export const dynamic = "force-dynamic";
const PENDING = "Your Pet Vault payment is still going through. Check your account in a few minutes. You don't need to pay again. Questions: support@petpassgo.com.";
const RENEWING = "Your Pet Vault renewal is being processed. Pet Vault opens again as soon as the payment goes through. You don't need to buy it again. Questions: support@petpassgo.com.";
const CHECKING = "You already have a Pet Vault subscription, and we couldn't confirm its payment just now. Please don't buy it again. Try again in a few minutes, or email support@petpassgo.com.";
const BUSY = "Your payment page is being prepared. Please try again in a few seconds.";
const TRIP_DONE = "A payment for this trip already went through. Open My Trips in a minute. If it isn't unlocked, email support@petpassgo.com and we'll sort it out.";
const RENEW_TEXT = "Pet Vault renews at $6.99 USD a month until you cancel. Cancel anytime in your PetPassGo account.";


// plan: "pass" ($29.99, non-members), "member_pass" ($14.99, active members only),
// "join" ($6.99/mo membership + this trip at $14.99), "membership" (membership only).
export async function POST(req) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("stripe route", e?.message);
    return NextResponse.json({ error: "Checkout isn't available right now. Please try again in a little while or email support@petpassgo.com." }, { status: 503 });
  }
}

async function handle(req) {
  const user = await userFromReq(req);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Bad request" }, { status: 400 }); }
  const plan = body?.plan;
  const tripId = body?.trip_id || null;
  // First-touch attribution -> Stripe metadata (whitelisted, length-capped; optional).
  const attribution = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid", "fbclid", "ttclid"]) {
    const v = body?.attribution?.[k];
    if (typeof v === "string" && v) attribution[k] = v.slice(0, 200);
  }
  if (!["pass", "member_pass", "join", "membership"].includes(plan)) return NextResponse.json({ error: "Unknown plan" }, { status: 400 });
  // The 14-day withdrawal waiver only applies to EU/EEA/UK/Swiss buyers.
  const euUk = needsWithdrawalConsent(req);
  if (euUk && !consentAccepted(body)) return NextResponse.json({ error: WITHDRAWAL_BLOCKED }, { status: 400 });

  const sb = serviceClient(), tripPlan = plan !== "membership";
  if (tripPlan && !/^[0-9a-f-]{36}$/i.test(String(tripId || ""))) return NextResponse.json({ error: "Missing trip" }, { status: 400 });

  // Our record AND Stripe are asked, so a late message, a missed one or a failed read can never sell a second Pet Vault.
  // Asked twice: now, and again once this person's one payment page is reserved and nobody else can start a purchase for them.
  const no = (status, body) => ({ status, body });
  const look = async () => {
    let row = await membershipRow(sb, user.id), sure = true; const subs = await subscriptionsFor(sb, user.id, row);
    // A subscription runs at Stripe and Pet Vault isn't open here: work it out from its payments now. What opens is what was paid for.
    if (!rowIsActive(row) && chargingSubscriptions(subs).length) { try { row = (await syncMembership(sb, user.id)).row; } catch (e) { sure = false; console.error("checkout sync", e?.message); } }
    const vault = vaultState(row, subs, { sure }), member = vault === "member";
    if (vault === "renewing") return { refused: no(409, { error: RENEWING, state: "renewing" }) };
    if (vault === "checking") return { refused: no(409, { error: CHECKING, state: "checking" }) };
    if (plan === "member_pass" && !member) return { refused: no(403, { error: "The $14.99 USD pass is for members." }) };
    if (plan !== "member_pass" && vault === "past_due") return { refused: no(409, { error: "Your last Pet Vault payment didn't go through. Update your card in your account, under Billing, and we'll try the payment again. It opens as soon as that goes through. You don't need to buy it twice.", state: "past_due" }) };
    if (plan !== "member_pass" && vault === "pending") return { refused: no(409, { error: PENDING, state: "pending" }) };
    if ((plan === "join" || plan === "membership") && member) return { refused: no(409, { error: "You're already a member. Pet Vault is open in your account.", state: "member" }) };
    // The standalone $29.99 pass is retired: a Travel Pass comes with Pet Vault ("join"), or at the member price for members.
    const effPlan = plan === "pass" ? (member ? "member_pass" : "join") : plan;
    if (effPlan === "membership") return { effPlan, itinerary: null };
    const { data: trip, error: tripErr } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", user.id).maybeSingle();
    if (tripErr) throw tripErr;
    if (!trip) return { refused: no(404, { error: "Trip not found" }) };
    if (trip.paid) return { refused: no(409, { error: "This trip is already unlocked." }) };
    // The saved trip is judged, not what the page says about it. A trip we can't stand behind is never sold.
    const held = await tripHold(sb, trip, trip.checkout_key);
    if (held) return { refused: no(409, { error: held.message, reason: held.reason, held: true }) };
    return { effPlan, itinerary: tripPrint(trip) };
  };
  const first = await look();
  if (first.refused) return NextResponse.json(first.refused.body, { status: first.refused.status });
  const { effPlan, itinerary } = first;

  const customer = await customerFor(sb, user);
  const base = siteUrl(req);
  if (body?.marketing_opt_in === true) await saveMarketingConsent(sb, user.id, { optIn: true, source: marketingSourceForPlan(effPlan) });
  const consent = euUk ? await recordWithdrawalConsent(sb, { userId: user.id, email: user.email, plan: effPlan }) : null;
  const meta = { user_id: user.id, trip_id: effPlan === "membership" ? "" : tripId, plan: effPlan, attempt_id: "{ATTEMPT}", policy: POLICY_VERSION, ...(itinerary ? { itinerary } : {}), ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) };
  const params = {
    customer,
    client_reference_id: user.id,
    metadata: meta,
    success_url: `${base}/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/account?checkout=canceled`,
    ...(await paymentMethods(stripe())),
    adaptive_pricing: { enabled: false }, // the price and the renewal text say US dollars, so that is what is charged
  };
  if (effPlan === "pass" || effPlan === "member_pass") {
    Object.assign(params, {
      mode: "payment",
      line_items: [{ price: await priceId(effPlan), quantity: 1 }],
      payment_intent_data: { metadata: meta },
      // Show the card already on file (e.g. the membership card) so returning customers just tap Pay.
      saved_payment_method_options: { payment_method_save: "enabled", allow_redisplay_filters: ["always", "limited", "unspecified"] },
    });
  } else {
    const items = [{ price: await priceId("membership"), quantity: 1 }];
    if (effPlan === "join") items.push({ price: await priceId("member_pass"), quantity: 1 });
    Object.assign(params, {
      mode: "subscription", line_items: items, subscription_data: { metadata: { user_id: user.id, policy: POLICY_VERSION, renew_consent_at: new Date().toISOString(), renew_terms: "6.99 USD monthly until canceled", ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) } },
      custom_text: { submit: { message: RENEW_TEXT } },
      payment_method_data: { allow_redisplay: "always" }, // card can be offered again on later Travel Pass checkouts
      saved_payment_method_options: { allow_redisplay_filters: ["always", "limited", "unspecified"] },
    });
  }
  const r = await openPaymentPage(sb, {
    who: { userId: user.id, email: String(user.email || "").trim().toLowerCase(), customer }, want: { plan: effPlan, tripId: effPlan === "membership" ? null : tripId, itinerary }, build: params,
    check: async () => { const again = await look(); return again.refused || (again.effPlan !== effPlan || again.itinerary !== itinerary ? no(409, { error: "Your trip or membership changed a moment ago. Please try again." }) : null); },
  });
  if (r.refused) return NextResponse.json(r.refused.body, { status: r.refused.status });
  if (r.busy) return NextResponse.json({ error: BUSY, state: "busy" }, { status: 409 });
  if (r.finished) {
    // This person just paid, here or in another tab. Nothing more is sold; what they bought is opened now.
    if (isPaid(r.finished)) await fulfilSession(sb, r.finished).catch((e) => console.error("checkout finish", e?.message));
    return NextResponse.json({ error: r.finished.metadata?.trip_id ? TRIP_DONE : PENDING, state: "pending" }, { status: 409 });
  }
  return NextResponse.json({ url: r.url });
}
