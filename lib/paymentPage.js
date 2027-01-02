// One open payment page per person. The place is reserved in the database first, in one step, so two tabs, two devices or two requests at the
// same instant always end up with the same page. The page itself is asked for under the reservation's own number with the exact request saved
// with it: asking Stripe again, even after a crash, gives the same page and never a second one.
import { stripe } from "./stripeServer";
import { POLICY_VERSION } from "./purchasePolicy";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

export async function endAttempt(sb, id, state) {
  const { error } = await sb.from("purchase_attempts").update({ state, ended_at: new Date().toISOString() }).eq("id", id).eq("state", "open");
  if (error) throw error;
}

// Pages made before reservations existed. An open one is closed; one that was just paid for the same thing ends this purchase.
// -> the finished page, or null
async function olderPages(customer, want) {
  for await (const s of stripe().checkout.sessions.list({ customer, limit: 100 })) {
    if (s.metadata?.attempt_id) continue;
    if (s.status === "open" && !(await closePage(s.id))) return stripe().checkout.sessions.retrieve(s.id);
    if (s.status === "complete" && ((want.tripId && s.metadata?.trip_id === want.tripId && !(await neverPaid(s))) || (s.mode === "subscription" && s.payment_status === "unpaid" && !(await neverPaid(s))))) return s;
  }
  return null;
}

// Finished at Stripe, but the bank said no days later. Nothing was paid, and the person may try again.
async function neverPaid(s) {
  if (s.status !== "complete" || s.payment_status !== "unpaid") return false;
  const sub = idOf(s.subscription), pi = idOf(s.payment_intent);
  if (sub) return ["incomplete_expired", "canceled"].includes((await stripe().subscriptions.retrieve(sub)).status);
  return pi ? ["canceled", "requires_payment_method"].includes((await stripe().paymentIntents.retrieve(pi)).status) : false;
}

// -> true when it is closed, false when it was paid first
async function closePage(id) {
  try { await stripe().checkout.sessions.expire(id); return true; } catch (e) {
    const now = await stripe().checkout.sessions.retrieve(id);
    if (now.status === "complete") return false;
    if (now.status === "expired") return true;
    throw e;
  }
}

// who: { userId, email, customer }  want: { plan, tripId, itinerary }
// build(attempt id) -> the Stripe request. check() -> null, or the reason this purchase must not be sold any more.
// -> { url } | { refused } | { finished: session } (a payment for this person went through, or is going through)
export async function openPaymentPage(sb, { who, want, build, check, onReserved }) {
  const older = who.customer ? await olderPages(who.customer, want) : null;
  if (older) return { finished: older };
  for (let turn = 0; turn < 6; turn++) {
    const { data, error } = await sb.rpc("reserve_purchase", { p_user: who.userId || null, p_email: who.email, p_plan: want.plan, p_trip: want.tripId || null, p_itinerary: want.itinerary || null, p_params: build, p_policy: POLICY_VERSION });
    if (error) throw error;
    const a = data.attempt;
    // Someone may have paid between our first look and this reservation. Looked at again now that nobody else can start one.
    if (data.new) {
      const refused = await check();
      if (refused) { await endAttempt(sb, a.id, "closed"); return { refused }; }
    }
    if (onReserved) await onReserved(a);
    let page = a.stripe_checkout_session_id ? await stripe().checkout.sessions.retrieve(a.stripe_checkout_session_id) : null;
    if (!page) {
      page = await stripe().checkout.sessions.create(withAttempt(a.params, a.id), { idempotencyKey: `attempt_${a.id}` });
      const { error: saveErr } = await sb.from("purchase_attempts").update({ stripe_checkout_session_id: page.id }).eq("id", a.id).is("stripe_checkout_session_id", null);
      if (saveErr) throw saveErr;
      // Stripe repeats its first answer to the same request, so ask how the page is now.
      if (!data.new) page = await stripe().checkout.sessions.retrieve(page.id);
    }
    if (page.status === "complete") { if (!(await neverPaid(page))) return { finished: page }; await endAttempt(sb, a.id, "closed"); continue; }
    if (page.status === "expired") { await endAttempt(sb, a.id, "closed"); continue; }
    if (data.same) return { url: page.url };
    if (!(await closePage(page.id))) return { finished: await stripe().checkout.sessions.retrieve(page.id) };
    await endAttempt(sb, a.id, "closed");
  }
  throw new Error("the payment page kept changing");
}

// "{ATTEMPT}" stands for the reservation's number in the saved request.
const withAttempt = (params, id) => JSON.parse(JSON.stringify(params).replaceAll("{ATTEMPT}", id));
