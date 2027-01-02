import { sendResendEmail } from "./serverEmail";
import { SITE_URL } from "./site";
import { WITHDRAWAL_CONFIRMED } from "./withdrawal";
import { receiptFor } from "./stripeServer";
import { alertPerson } from "./paymentAlert";

const PLAN_NAME = {
  pass: "Travel Pass",
  member_pass: "Travel Pass at the member price",
  join: "Pet Vault membership and a Travel Pass",
  membership: "Pet Vault membership",
};

export function formatMoney(cents, currency) {
  if (typeof cents !== "number") return null;
  return `$${(cents / 100).toFixed(2)} ${(currency || "usd").toUpperCase()}`;
}

export function purchaseConfirmationText({ plan, amountLine, withdrawal = false, receiptUrl = null, finishUrl = null }) {
  const name = PLAN_NAME[plan] || "PetPassGo purchase";
  const lines = [
    "Thank you for your purchase!",
    "",
    amountLine ? `Your ${name} is confirmed. You paid ${amountLine}.` : `Your ${name} is confirmed.`,
  ];
  if (receiptUrl) lines.push(`Your receipt: ${receiptUrl}`);
  lines.push("");
  if (withdrawal) lines.push(WITHDRAWAL_CONFIRMED, "");
  if (plan === "membership" || plan === "join") {
    lines.push("Pet Vault renews at $6.99 USD a month until you cancel. You can cancel online anytime, no phone call, and you keep access through the period you have paid.", `Cancel or manage Pet Vault: ${SITE_URL}/account?tab=billing`, "");
  }
  if (plan !== "membership") {
    lines.push(`Flight-Ready Guarantee: If your pet is refused boarding because a requirement we showed you was wrong, we refund your Travel Pass. Terms: ${SITE_URL}/guarantee`, "");
  }
  if (finishUrl) lines.push(`No password yet? Finish setting up here: ${finishUrl}`, "");
  lines.push(`Open your account: ${SITE_URL}/account`, "", "Questions? Just reply to this email.", "", "— PetPassGo");
  return lines.join("\n");
}

function sessionEmail(session) {
  return String(session?.customer_details?.email || session?.customer_email || "").trim().toLowerCase();
}

// One receipt per paid checkout, for every buyer. Safe to call any number of times: the email service is given the same number for the same
// purchase, and purchase_emails is written only once the message was accepted. A receipt that can't go out now never holds up the access:
// it becomes its own task and is tried again. again = this IS that task, so a failure has to be reported to it.
export async function sendPurchaseConfirmation(sb, session, { again = false } = {}) {
  if (!session?.id) return;
  const consentId = session.metadata?.withdrawal_consent_id || null;
  const withdrawal = session.metadata?.withdrawal_consent === "1";
  if (withdrawal && consentId) {
    const { error } = await sb.from("withdrawal_consents").update({ stripe_checkout_session_id: session.id }).eq("id", consentId).is("stripe_checkout_session_id", null);
    if (error) throw error;
  }
  const sent = await sb.from("purchase_emails").select("stripe_checkout_session_id").eq("stripe_checkout_session_id", session.id).maybeSingle();
  if (sent.data) return;

  let to = sessionEmail(session);
  if (!to && session.metadata?.user_id) {
    const { data: u } = await sb.auth.admin.getUserById(session.metadata.user_id);
    to = String(u?.user?.email || "").trim().toLowerCase();
  }
  if (!to) return alertPerson(sb, "receipt", session.id, ["The purchase is on the account, but there is no email address for its receipt."]);

  let result = { ok: false, status: 0 };
  if (process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL) {
    const receiptUrl = await receiptFor(session);
    // A buyer who closed the page before choosing a password gets the way back in their receipt.
    let finishUrl = null;
    if (session.metadata?.guest_checkout_id) {
      const { data: g } = await sb.from("guest_checkouts").select("claimed_at").eq("id", session.metadata.guest_checkout_id).maybeSingle();
      if (g && !g.claimed_at) finishUrl = `${SITE_URL}/welcome?session_id=${session.id}`;
    }
    result = await sendResendEmail({
      to,
      subject: "Thank you! Your PetPassGo receipt",
      text: purchaseConfirmationText({ plan: session.metadata?.plan, amountLine: formatMoney(session.amount_total, session.currency), withdrawal, receiptUrl, finishUrl }),
      kind: "purchase_confirmation", idempotencyKey: `receipt-${session.id}`,
    });
  }
  // An address that is refused will be refused every time: a person is told instead of trying forever.
  if (!result.ok && result.status >= 400 && result.status < 500 && ![401, 403, 409, 429].includes(result.status)) return alertPerson(sb, "receipt", session.id, ["The purchase is on the account. Only the receipt email failed. Check the address in Stripe."]);
  if (!result.ok) {
    if (again) throw new Error("the receipt email wasn't accepted");
    const { error } = await sb.from("payment_tasks").upsert([{ id: `receipt:${session.id}`, kind: "receipt", ref: session.id, data: {} }], { onConflict: "id", ignoreDuplicates: true });
    if (error) throw error;
    return;
  }
  const { error } = await sb.from("purchase_emails").insert({ stripe_checkout_session_id: session.id });
  if (error && error.code !== "23505") throw error;
  if (withdrawal && consentId) await sb.from("withdrawal_consents").update({ email_sent_at: new Date().toISOString() }).eq("id", consentId).is("email_sent_at", null);
}
