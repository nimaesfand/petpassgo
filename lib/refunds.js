// What a refund made in Stripe does to access (founder decisions, January 1, 2027):
//   A full refund, gone through, of the Pet Vault month that was running ends what that payment paid for and stops that subscription's renewal.
//   A refund of a month that was over, or of a second payment for the same month, ends nothing.
//   A part of a payment, a dispute, a Travel Pass and anything that can't be read for certain go to a person, and nothing is touched.
// The payment is judged first. Only then is anything canceled or compared. A refund on its way or sent back by the bank is not a refund.
// Accounts, pets, records, contact pages, gifts from the team and Travel Passes paid for separately are never touched.
import { stripe, invoicesOf, moneyBack, syncMembership, userIdForCustomer } from "./stripeServer";
import { alertPerson, closeCasesAbout } from "./paymentAlert";
import { chargingSubscriptions, refundLine } from "./billingRules";
import { coversPass, refundedMonth } from "./paidThrough";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);
export const invoiceSubscription = (o) => idOf(o?.subscription || o?.parent?.subscription_details?.subscription);
const OURS = new Set(["already_member", "member_price_difference"]);
const LOOK_AGAIN_MS = 6 * 3600 * 1000;

// Stripe sends two messages about one refund, and both can get here at once. The second finds the subscription already canceled: that is done, not a fault.
async function stopRenewal(subId) {
  try { await stripe().subscriptions.cancel(subId, { prorate: false }); } catch (e) { if ((await stripe().subscriptions.retrieve(subId)).status !== "canceled") throw e; }
}

// -> undefined when it is settled, or { again: ms } while a refund is still on its way: then it is looked at again, message or no message.
export async function applyRefund(sb, chargeId) {
  const charge = await stripe().charges.retrieve(chargeId), money = await moneyBack(charge);
  const invoice = charge.invoice ? await stripe().invoices.retrieve(idOf(charge.invoice)) : null, subId = invoiceSubscription(invoice);
  const sub = subId ? await stripe().subscriptions.retrieve(subId) : null, userId = sub ? sub.metadata?.user_id || (await userIdForCustomer(sb, idOf(sub.customer))) : null;
  const compare = () => (userId ? syncMembership(sb, userId, idOf(sub.customer)) : null);
  for (const r of money.failed) {
    await alertPerson(sb, "refund_failed", r.id, ["The bank sent it back, or it was canceled. The customer doesn't have this money; it is in the Stripe balance again.", "Find another way to refund it. If a Pet Vault month was closed for it, the time that payment covers is open again, but it won't renew."]);
  }
  if (money.failed.length && !money.full) await compare(); // a month that was closed for it counts as paid again
  const again = money.waiting.length ? { again: LOOK_AGAIN_MS } : undefined;
  if (!money.done.length) return again;
  if (money.done.every((r) => OURS.has(r.metadata?.why))) return again; // the site gave back a duplicate itself
  const line = refundLine({ ...charge, amount_refunded: money.back });
  if (!money.full) { await alertPerson(sb, "refund_partial", `${chargeId}:${money.back}`, [line, "Nothing was closed. Decide whether anything should be."]); return again; }
  if (!sub) { await alertPerson(sb, "refund_pass", chargeId, [line, "It wasn't a Pet Vault payment. The trip is still open. Decide whether it should be."]); return; }
  const month = refundedMonth({ invoice, all: await invoicesOf(subId), at: money.lastAt, charge }), pass = coversPass(invoice);
  if (month === "unclear") { await alertPerson(sb, "refund_unclear", chargeId, [line, "It isn't certain which Pet Vault month this was, so nothing was canceled or closed. Look at the payment in Stripe and decide."]); return; }
  if (month === "current" && chargingSubscriptions([sub]).length) await stopRenewal(subId);
  await compare(); // what is still paid for stays open: another paid month or subscription, and time given by the team
  const what = { current: "It was the Pet Vault month that was running. What that payment paid for has ended, and that subscription won't renew.", older: "That Pet Vault month was already over, so nothing was closed or canceled.", covered: "Another payment covers the same Pet Vault time, so nothing was closed or canceled." }[month];
  await alertPerson(sb, pass ? "refund_bundle" : "refunded", chargeId, [line, what, ...(pass ? ["All of it went back, so the Travel Pass bought with it was refunded too. Its trip is still open. Decide whether it should be."] : [])]);
  await closeCasesAbout(sb, "refund_partial", chargeId, "the rest was refunded too"); // one case per earlier part, each with its own amount
}
