// Brings a payment that needs a person to a person. Sent to the support inbox, with Stripe and PetPassGo reference numbers only:
// no name, email, pet or trip. Never throws, and the same problem is emailed once a day at most.
import { sendResendEmail } from "./serverEmail";

const SUPPORT = "support@petpassgo.com";
const TITLE = {
  unfinished: "A paid purchase isn't finished",
  claim_failed: "A paid purchase couldn't be added to an account",
  repaired: "A payment was missed and has now been added",
  two_vaults: "Someone is paying for Pet Vault twice",
  trip_missing: "A Travel Pass was paid for, but its trip is gone",
  trip_twice: "A Travel Pass was paid for twice",
  refund_review: "A duplicate payment needs a refund by hand",
  refunded: "A payment was refunded",
  disputed: "A payment was disputed",
  receipt: "A receipt email couldn't be sent",
  check_failed: "The daily payment check didn't finish",
};

export async function alertPerson(kind, ref, lines = []) {
  const title = TITLE[kind] || "A payment needs a look";
  console.error("payment_needs_person", kind, ref);
  if (!process.env.RESEND_API_KEY || !process.env.REMINDER_FROM_EMAIL) { console.error("payment_alert_not_sent", kind, ref); return false; }
  const day = new Date().toISOString().slice(0, 10);
  const r = await sendResendEmail({
    to: SUPPORT, kind: `payment_${kind}`, subject: `PetPassGo payments: ${title}`, idempotencyKey: `payment-${kind}-${ref}-${day}`,
    text: [`${title}.`, "", ...lines, "", `Reference: ${ref}`, "Search for the reference in Stripe to find the payment and the customer."].join("\n"),
  }).catch(() => null);
  if (!r?.ok) console.error("payment_alert_not_sent", kind, ref);
  return !!r?.ok;
}
