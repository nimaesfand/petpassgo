import { NextResponse } from "next/server";
import { stripe, priceId, siteUrl, serviceClient, isMember } from "@/lib/stripeServer";
import { cleanTrip, userIdByEmail } from "@/lib/guestCheckout";
import { routeAllowed } from "@/lib/airports";
import { consentAccepted, WITHDRAWAL_BLOCKED } from "@/lib/withdrawal";
import { needsWithdrawalConsent } from "@/lib/geo";
import { attachConsentSession, consentMetadata, recordWithdrawalConsent } from "@/lib/withdrawalRecord";
import { RENEWAL_BLOCKED, renewalAccepted, RENEWAL_TERMS_VERSION } from "@/lib/renewalTerms";
import { travelPassBlock, tripLabel } from "@/lib/tripEligibility";
import { expireQuietly, recordRenewalConsent } from "@/lib/moneyServer";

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
  // Both guest plans start Pet Vault: the ticked renewal box is required (B1.12).
  if (!renewalAccepted(body)) return NextResponse.json({ error: RENEWAL_BLOCKED, renewal: RENEWAL_TERMS_VERSION }, { status: 400 });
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

  // Already has an account? Log in instead (no second membership).
  const uid = await userIdByEmail(sb, email);
  if (uid) return NextResponse.json({ action: "login", member: await isMember(sb, uid) });

  // Same server check as signed-in checkout: covered trips and past trips never reach Stripe.
  if (trip) {
    const block = await travelPassBlock(sb, trip);
    if (block) return NextResponse.json({ error: block.error, included: !!block.included, past: !!block.past }, { status: block.status });
  }

  const { data: row, error } = await sb.from("guest_checkouts").insert({ plan, trip, attribution, marketing_opt_in: body?.marketing_opt_in === true }).select("id").single();
  if (error) throw error;

  const consent = euUk ? await recordWithdrawalConsent(sb, { email, plan, guestCheckoutId: row.id }) : null;
  const base = siteUrl(req);
  const meta = { guest: "1", guest_checkout_id: row.id, plan, ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) };
  const params = {
    metadata: meta,
    client_reference_id: row.id,
    customer_email: email,
    custom_fields: NAME_FIELDS,
    success_url: `${base}/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${base}${cancelPath}`,
    allow_promotion_codes: false,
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
      subscription_data: {
        description: plan === "join" ? `Pet Vault + Travel Pass · ${tripLabel(trip)}` : "Pet Vault",
        metadata: { guest_checkout_id: row.id, renew_consent_at: new Date().toISOString(), renew_terms: RENEWAL_TERMS_VERSION, ...attribution, ...(consent ? consentMetadata(consent.id, consent.consented_at) : {}) },
      },
      custom_text: { submit: { message: "Pet Vault renews at $6.99 USD a month until you cancel. Cancel anytime online in your PetPassGo account." } },
      payment_method_data: { allow_redisplay: "always" },
    });
  }
  const session = await stripe().checkout.sessions.create(params);
  try {
    await recordRenewalConsent(sb, { req, guestCheckoutId: row.id, email, plan, sessionId: session.id });
  } catch (e) {
    await expireQuietly(session.id);
    throw e;
  }
  await sb.from("guest_checkouts").update({ stripe_checkout_session_id: session.id }).eq("id", row.id);
  if (consent) await attachConsentSession(sb, consent.id, session.id);
  return NextResponse.json({ action: "checkout", url: session.url });
}
