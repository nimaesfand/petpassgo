// One open payment page per person. The place is reserved in the database first, in one step, so two tabs, two devices or two requests at the
// same instant always end up with the same page. The page itself is asked for under the reservation's own number with the exact request saved
// with it: asking Stripe again, even after a crash, gives the same page and never a second one.
import { stripe } from "./stripeServer";
import { POLICY_TEXT, POLICY_VERSION } from "./purchasePolicy";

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

// A reservation is only a place in line. Nobody, not even another request for the same purchase, gets a payment page for it until the request
// that made it has looked once more at whether it may be sold, and has written down that the answer was yes.
const WAIT_MS = 6000, ABANDONED_MS = 60000;
// Only while nobody was told yes: then no page can exist, and closing it can't lose a payment.
async function freeIt(sb, a) { const { error } = await sb.from("purchase_attempts").update({ state: "closed", ended_at: new Date().toISOString() }).eq("id", a.id).eq("state", "open").is("checked_at", null); if (error) throw error; }
async function lastLook(sb, a, check) {
  try {
    const refused = await check();
    if (refused) { await freeIt(sb, a); return { refused }; }
    const { data, error } = await sb.from("purchase_attempts").update({ checked_at: new Date().toISOString() }).eq("id", a.id).eq("state", "open").is("checked_at", null).select("id");
    if (error) throw error;
    return { yes: !!data?.length };
  } catch (e) { await freeIt(sb, a).catch(() => {}); throw e; } // no answer: the place is free again
}
// Somebody else's reservation. -> "yes" | "gone" (refused or ended: start over) | "busy" (still being looked at)
async function theirLook(sb, a) {
  for (const end = Date.now() + WAIT_MS; ;) {
    const { data: now, error } = await sb.from("purchase_attempts").select("state,checked_at,created_at").eq("id", a.id).maybeSingle();
    if (error) throw error;
    if (now?.state !== "open") return "gone";
    if (now.checked_at) return "yes";
    if (Date.now() - Date.parse(now.created_at) > ABANDONED_MS) { await freeIt(sb, a); return "gone"; } // the request that made it has stopped
    if (Date.now() > end) return "busy";
    await new Promise((r) => setTimeout(r, 250));
  }
}

// who: { userId, email, customer }  want: { plan, tripId, itinerary }  order: a guest's own order, kept with the reservation
// build(attempt id) -> the Stripe request. check() -> null, or the reason this purchase must not be sold any more.
// onReserved(attempt): what has to be on file before there is a page. It gets the reservation, and may only use what is saved in it.
// -> { url } | { refused } | { busy } | { finished: session } (a payment for this person went through, or is going through)
export async function openPaymentPage(sb, { who, want, order = null, build, check, onReserved }) {
  const older = who.customer ? await olderPages(who.customer, want) : null;
  if (older) return { finished: older };
  for (let turn = 0; turn < 6; turn++) {
    const { data, error } = await sb.rpc("reserve_purchase", { p_user: who.userId || null, p_email: who.email, p_plan: want.plan, p_trip: want.tripId || null, p_itinerary: want.itinerary || null, p_params: build, p_payload: order, p_policy: POLICY_VERSION, p_policy_text: POLICY_TEXT });
    if (error) throw error;
    const a = data.attempt;
    // Someone may have paid between our first look and this reservation. Looked at again now that nobody else can start one.
    if (data.new) { const look = await lastLook(sb, a, check); if (look.refused) return look; if (!look.yes) continue; }
    else if (!a.checked_at) { const look = await theirLook(sb, a); if (look === "busy") return { busy: true }; if (look === "gone") continue; }
    if (onReserved) await onReserved(a);
    let page = a.stripe_checkout_session_id ? await stripe().checkout.sessions.retrieve(a.stripe_checkout_session_id) : null;
    if (!page) {
      page = await stripe().checkout.sessions.create(withAttempt(a.params, a.id), { idempotencyKey: `attempt_${a.id}` });
      const { error: saveErr } = await sb.from("purchase_attempts").update({ stripe_checkout_session_id: page.id }).eq("id", a.id).is("stripe_checkout_session_id", null);
      if (saveErr) throw saveErr;
      page = await stripe().checkout.sessions.retrieve(page.id); // Stripe repeats its first answer to the same request, so ask how the page is now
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
