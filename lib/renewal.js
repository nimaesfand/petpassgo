// A month of Pet Vault ends and the next one starts. Stripe writes the invoice at once and would charge the card about an hour later. Pet Vault
// is only open for time that was paid for, so a customer whose card works would be locked out for that hour. We ask Stripe to charge it now.
// It is the same invoice and the same amount, and an invoice can be paid only once, whoever asks. Nothing opens before the payment went through.
// If our message to Stripe is lost, Stripe still charges by itself within the hour. If the card is refused, Stripe's own later tries go on.
import { stripe } from "./stripeServer";
import { renewalToCharge, worthAnotherTry } from "./renewalRules.js";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);

// -> true when Stripe was asked to charge, whatever came of it: look at the payments again. false = nothing to do.
export async function chargeRenewal(sub) {
  const ref = idOf(sub?.latest_invoice);
  if (!ref || sub.status !== "active") return false;
  const invoice = await stripe().invoices.retrieve(ref);
  if (!renewalToCharge(sub, invoice)) return false;
  try { await stripe().invoices.pay(invoice.id); } catch (e) {
    if (worthAnotherTry(e)) throw e; // Stripe couldn't be reached: this message stays open and is tried again
    console.error("renewal charge", e?.code || e?.type); // refused, no card, or somebody else just did it: Stripe's answer is read next
  }
  return true;
}
