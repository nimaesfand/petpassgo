import { NextResponse } from "next/server";
import { stripe, priceId, userFromReq, membershipRow, subscriptionsFor, syncSubscription, customerFor, siteUrl, serviceClient } from "@/lib/stripeServer";
import { bestSubscription, earlierPages, rowIsActive, vaultState } from "@/lib/billingRules";
import { consentAccepted, WITHDRAWAL_BLOCKED } from "@/lib/withdrawal";
import { needsWithdrawalConsent } from "@/lib/geo";
import { liveTripHold } from "@/lib/liveTripCheck";
import { attachConsentSession, consentMetadata, recordWithdrawalConsent } from "@/lib/withdrawalRecord";
import { saveMarketingConsent } from "@/lib/marketingServer";
import { marketingSourceForPlan } from "@/lib/marketing";

export const dynamic = "force-dynamic";
const PENDING = "Your Pet Vault payment is still going through. Check your account in a few minutes. You don't need to pay again. Questions: support@petpassgo.com.";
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

  const sb = serviceClient();
  // Our record AND Stripe are asked, so a late message, a missed one or a failed read can never sell a second Pet Vault.
  const row = await membershipRow(sb, user.id);
  const subs = await subscriptionsFor(sb, user.id, row);
  const vault = vaultState(row, subs), member = vault === "member";
  if (plan === "member_pass" && !member) return NextResponse.json({ error: "The $14.99 USD pass is for members." }, { status: 403 });
  if (member && !rowIsActive(row)) await syncSubscription(sb, bestSubscription(subs), user.id).catch((e) => console.error("checkout sync", e?.message)); // paid at Stripe but not open here: open it
  if (plan !== "member_pass" && vault === "past_due") return NextResponse.json({ error: "Your last Pet Vault payment didn't go through. Update your card in your account, under Billing, and it opens again. You don't need to buy it twice.", state: "past_due" }, { status: 409 });
  if (plan !== "member_pass" && vault === "pending") return NextResponse.json({ error: PENDING, state: "pending" }, { status: 409 });
  if ((plan === "join" || plan === "membership") && member) return NextResponse.json({ error: "You're already a member. Pet Vault is open in your account.", state: "member" }, { status: 409 });
  // The standalone $29.99 pass is retired: a Travel Pass comes with Pet Vault ("join"),
  // or at the member price for members. Old "pass" requests map here.
  const effPlan = plan === "pass" ? (member ? "member_pass" : "join") : plan;

  if (effPlan !== "membership") {
    if (!tripId) return NextResponse.json({ error: "Missing trip" }, { status: 400 });
    const { data: trip, error: tripErr } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", user.id).maybeSingle();
    if (tripErr) throw tripErr;
    if (!trip || trip.user_id !== user.id) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    if (trip.paid) return NextResponse.json({ error: "This trip is already unlocked." }, { status: 409 });
    // The saved trip is judged, not what the page says about it. A trip we can't stand behind is never sold.
    const held = await liveTripHold(sb, trip, trip.checkout_key);
    if (held) return NextResponse.json({ error: held.message, reason: held.reason, held: true }, { status: 409 });
  }

  const customer = await customerFor(sb, user);
  const base = siteUrl(req);
  const want = { plan: effPlan, tripId: effPlan === "membership" ? "" : tripId };
  const pagesNow = async () => earlierPages((await stripe().checkout.sessions.list({ customer, limit: 100 })).data, want);
  // A page already open for this same purchase is used again; one for a different purchase is closed. So two tabs can't both be paid.
  const before = await pagesNow();
  if (before.tripDone) return NextResponse.json({ error: TRIP_DONE }, { status: 409 });
  if (before.vaultPending) return NextResponse.json({ error: PENDING, state: "pending" }, { status: 409 });
  for (const id of before.close) await stripe().checkout.sessions.expire(id);
  if (body?.marketing_opt_in === true) {
    await saveMarketingConsent(sb, user.id, { optIn: true, source: marketingSourceForPlan(effPlan) });
  }
  if (before.reuse) return NextResponse.json({ url: before.reuse.url });
  const consent = euUk ? await recordWithdrawalConsent(sb, { userId: user.id, email: user.email, plan: effPlan }) : null;
  const meta = { user_id: user.id, trip_id: effPlan === "membership" ? "" : tripId, plan: effPlan, ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) };
  const params = {
    customer,
    client_reference_id: user.id,
    metadata: meta,
    success_url: `${base}/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/account?checkout=canceled`,
    allow_promotion_codes: true,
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
      mode: "subscription", line_items: items, subscription_data: { metadata: { user_id: user.id, renew_consent_at: new Date().toISOString(), renew_terms: "6.99 USD monthly until canceled", ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) } },
      custom_text: { submit: { message: RENEW_TEXT } },
      payment_method_data: { allow_redisplay: "always" }, // card can be offered again on later Travel Pass checkouts
      saved_payment_method_options: { allow_redisplay_filters: ["always", "limited", "unspecified"] },
    });
  }
  const session = await stripe().checkout.sessions.create(params);
  if (consent) await attachConsentSession(sb, consent.id, session.id);
  // Two requests at the same moment each made a page: both look again, both keep the earliest one and close the rest.
  const after = await pagesNow();
  for (const id of after.close) { try { await stripe().checkout.sessions.expire(id); } catch (e) { console.error("checkout close", e?.message); } }
  return NextResponse.json({ url: after.reuse?.url || session.url });
}
