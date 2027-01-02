// What a refund made in Stripe does to access (founder decision, January 1, 2027):
//   A full refund of the Pet Vault month that is running now closes that month and stops that subscription's renewal. Nothing else.
//   A refund of an older month, or of a duplicate, never closes a newer paid month or a Travel Pass.
//   A part of a payment, a payment for both products, a Travel Pass and a dispute go to a person. Nothing closes by itself.
// Accounts, pets, records and contact pages are never touched.
import { stripe, invoicesOf, syncMembership, userIdForCustomer } from "./stripeServer";
import { alertPerson } from "./paymentAlert";
import { chargingSubscriptions, refundLine } from "./billingRules";
import { coversPass, paidEnd, vaultEnd } from "./paidThrough";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);
export const invoiceSubscription = (o) => idOf(o?.subscription || o?.parent?.subscription_details?.subscription);
const OURS = new Set(["already_member", "member_price_difference"]);

export async function applyRefund(sb, chargeId) {
  const charge = await stripe().charges.retrieve(chargeId), line = refundLine(charge);
  const refunds = [];
  for await (const r of stripe().refunds.list({ charge: chargeId, limit: 100 })) if (r.status !== "failed" && r.status !== "canceled") refunds.push(r);
  if (refunds.length && refunds.every((r) => OURS.has(r.metadata?.why))) return; // the site gave back a duplicate itself
  if (!charge.refunded) return alertPerson(sb, "refund_partial", `${chargeId}:${charge.amount_refunded}`, [line, "Nothing was closed. Decide whether anything should be."]);
  const invoice = charge.invoice ? await stripe().invoices.retrieve(idOf(charge.invoice)) : null, subId = invoiceSubscription(invoice);
  if (!subId) return alertPerson(sb, "refund_pass", chargeId, [line, "It wasn't a Pet Vault payment. The trip is still open. Decide whether it should be."]);
  const sub = await stripe().subscriptions.retrieve(subId), all = await invoicesOf(subId);
  const newer = paidEnd(all) > vaultEnd(invoice); // a later month that is paid and not refunded
  if (!newer && chargingSubscriptions([sub]).length) await stripe().subscriptions.cancel(subId, { prorate: false });
  const userId = sub.metadata?.user_id || (await userIdForCustomer(sb, idOf(sub.customer)));
  if (userId) await syncMembership(sb, userId, idOf(sub.customer)); // works out what is still paid for; another paid subscription keeps Pet Vault open
  if (coversPass(invoice)) return alertPerson(sb, "refund_bundle", chargeId, [line, newer ? "It was an earlier month, so Pet Vault stays open." : "The refunded Pet Vault month is closed and won't renew.", "The Travel Pass bought with it is still open. Decide whether it should be."]);
  await alertPerson(sb, "refunded", chargeId, [line, newer ? "It was an earlier month, so Pet Vault stays open." : "That Pet Vault month is closed and won't renew. Nothing else was changed."]);
}
