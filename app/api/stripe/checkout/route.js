import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { stripe, priceId, userFromReq, isMember, customerFor, siteUrl, serviceClient } from "@/lib/stripeServer";
import { consentAccepted, WITHDRAWAL_BLOCKED } from "@/lib/withdrawal";
import { needsWithdrawalConsent } from "@/lib/geo";
import { attachConsentSession, consentMetadata, recordWithdrawalConsent } from "@/lib/withdrawalRecord";
import { saveMarketingConsent } from "@/lib/marketingServer";
import { marketingSourceForPlan } from "@/lib/marketing";
import { RENEWAL_BLOCKED, renewalAccepted, RENEWAL_TERMS_VERSION } from "@/lib/renewalTerms";
import { travelPassBlock, tripLabel } from "@/lib/tripEligibility";
import { expireOtherOpenSessions, expireQuietly, recordRenewalConsent, startsPetVault } from "@/lib/moneyServer";

export const dynamic = "force-dynamic";
const RENEW_TEXT = "Pet Vault renews at $6.99 USD a month until you cancel. Cancel anytime online in your PetPassGo account.";

// plan: "member_pass" ($14.99 Travel Pass, active members only),
// "join" (Pet Vault $6.99/mo + this trip's $14.99 Travel Pass), "membership" (Pet Vault only).
// "pass" is the retired standalone pass and maps to one of the above.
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
  const member = await isMember(sb, user.id);
  if (plan === "member_pass" && !member) return NextResponse.json({ error: "Start Pet Vault to add a Travel Pass." }, { status: 403 });
  if ((plan === "join" || plan === "membership") && member) return NextResponse.json({ error: "You're already a member." }, { status: 409 });
  const effPlan = plan === "pass" ? (member ? "member_pass" : "join") : plan;
  // California auto-renewal: no Pet Vault checkout without the ticked renewal box (B1.12).
  if (startsPetVault(effPlan) && !renewalAccepted(body)) return NextResponse.json({ error: RENEWAL_BLOCKED, renewal: RENEWAL_TERMS_VERSION }, { status: 400 });

  let trip = null;
  if (effPlan !== "membership") {
    if (!tripId || !/^[0-9a-f-]{36}$/i.test(String(tripId))) return NextResponse.json({ error: "Missing trip" }, { status: 400 });
    const { data } = await sb.from("trips").select("*").eq("id", tripId).maybeSingle();
    trip = data;
    if (!trip || trip.user_id !== user.id) return NextResponse.json({ error: "Trip not found" }, { status: 404 });
    if (trip.paid) return NextResponse.json({ error: "This trip is already unlocked." }, { status: 409 });
    // One server check for every way of paying: covered trips and past trips never reach Stripe.
    const block = await travelPassBlock(sb, trip);
    if (block) return NextResponse.json({ error: block.error, included: !!block.included, past: !!block.past }, { status: block.status });
  }

  const customer = await customerFor(sb, user);
  const base = siteUrl(req);
  if (body?.marketing_opt_in === true) {
    await saveMarketingConsent(sb, user.id, { optIn: true, source: marketingSourceForPlan(effPlan) });
  }
  const consent = euUk ? await recordWithdrawalConsent(sb, { userId: user.id, email: user.email, plan: effPlan }) : null;
  const meta = { user_id: user.id, trip_id: effPlan === "membership" ? "" : tripId, plan: effPlan, ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) };
  const label = trip ? tripLabel(trip) : "";
  const params = {
    customer,
    client_reference_id: user.id,
    metadata: meta,
    success_url: `${base}/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}/account?checkout=canceled`,
    allow_promotion_codes: false,
  };
  if (effPlan === "member_pass") {
    Object.assign(params, {
      mode: "payment",
      line_items: [{ price: await priceId("member_pass"), quantity: 1 }],
      payment_intent_data: { metadata: meta, description: `Travel Pass · ${label}` },
      // Show the card already on file (e.g. the membership card) so returning customers just tap Pay.
      saved_payment_method_options: { payment_method_save: "enabled", allow_redisplay_filters: ["always", "limited", "unspecified"] },
    });
  } else {
    const items = [{ price: await priceId("membership"), quantity: 1 }];
    if (effPlan === "join") items.push({ price: await priceId("member_pass"), quantity: 1 });
    Object.assign(params, {
      mode: "subscription", line_items: items,
      subscription_data: {
        description: effPlan === "join" ? `Pet Vault + Travel Pass · ${label}` : "Pet Vault",
        metadata: { user_id: user.id, renew_consent_at: new Date().toISOString(), renew_terms: RENEWAL_TERMS_VERSION, ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) },
      },
      custom_text: { submit: { message: RENEW_TEXT } },
      payment_method_data: { allow_redisplay: "always" }, // card can be offered again on later Travel Pass checkouts
      saved_payment_method_options: { allow_redisplay_filters: ["always", "limited", "unspecified"] },
    });
  }
  // One payment per trip (B1.2): a double click returns the same session, and any older open
  // checkout for this trip is closed so a second tab can't be paid.
  const opts = {};
  if (trip) {
    const fp = createHash("sha256").update(JSON.stringify(params)).digest("hex").slice(0, 16);
    opts.idempotencyKey = `trip_${trip.id}_${fp}_${Math.floor(Date.now() / 60000)}`;
  }
  const session = await stripe().checkout.sessions.create(params, opts);
  if (trip) await expireOtherOpenSessions(customer, trip.id, session.id);
  if (startsPetVault(effPlan)) {
    try {
      await recordRenewalConsent(sb, { req, userId: user.id, email: user.email, plan: effPlan, sessionId: session.id });
    } catch (e) {
      await expireQuietly(session.id);
      throw e;
    }
  }
  if (consent) await attachConsentSession(sb, consent.id, session.id);
  return NextResponse.json({ url: session.url });
}
