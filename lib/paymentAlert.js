// Brings a payment that needs a person to a person. The case is written down first, and it stays open until someone closes it.
// The email only points to it: if the email can't be sent, the case is still there, and the email is tried again until it is accepted.
// Stripe and PetPassGo reference numbers only: no name, email, pet or trip.
import { sendResendEmail } from "./serverEmail";

const SUPPORT = "support@petpassgo.com";
const TITLE = {
  unfinished: "A paid purchase has no account yet",
  claim_failed: "A paid purchase couldn't be added to an account",
  task_stuck: "A payment step keeps failing",
  repaired: "A payment was missed and has now been added",
  two_vaults: "Someone is paying for Pet Vault twice",
  trip_missing: "A Travel Pass was paid for, but its trip is gone",
  trip_twice: "A Travel Pass was paid for twice",
  trip_held: "A Travel Pass was paid for, but we can't stand behind its trip",
  refund_review: "A duplicate payment needs a refund by hand",
  refund_partial: "Part of a payment was refunded",
  refund_bundle: "Pet Vault and a Travel Pass were refunded together",
  refund_pass: "A Travel Pass payment was refunded",
  refunded: "A Pet Vault payment was refunded",
  refund_unclear: "A refund needs a decision",
  refund_failed: "A refund didn't reach the customer",
  grant_review: "Pet Vault time that no payment explains",
  claim_review: "An older purchase needs a look",
  passport_review: "An older saved passport needs a look",
  disputed: "A payment was disputed",
  receipt: "A receipt email couldn't be sent",
  check_failed: "The payment check didn't finish",
};
// These only tell. Everything else waits for a person.
const TELLS = new Set(["repaired", "refunded"]);

export async function sendCase(sb, c) {
  const title = TITLE[c.kind] || "A payment needs a look", tries = (c.notify_tries || 0) + 1;
  const ready = process.env.RESEND_API_KEY && process.env.REMINDER_FROM_EMAIL;
  const r = ready ? await sendResendEmail({
    to: SUPPORT, kind: `payment_${c.kind}`, subject: `PetPassGo payments: ${title}`, idempotencyKey: `payment-case-${c.id}`,
    text: [`${title}.`, "", ...(c.lines || []), "", `Reference: ${c.ref}`, "Search for the reference in Stripe to find the payment and the customer.", ...(c.needs_person ? ["", "This case stays open until someone closes it."] : [])].join("\n"),
  }).catch(() => null) : null;
  const wait = Math.min(24 * 60, 5 * 2 ** Math.min(tries, 9)) * 60000;
  const patch = r?.ok ? { notified_at: new Date().toISOString(), notify_tries: tries } : { notify_tries: tries, next_notify_at: new Date(Date.now() + wait).toISOString() };
  const { error } = await sb.from("payment_cases").update(patch).eq("id", c.id).is("notified_at", null);
  if (error) console.error("payment_case_update", c.kind, error.code);
  if (!r?.ok) console.error("payment_alert_not_sent", c.kind, c.ref);
  return !!r?.ok;
}

// Throws if the case can't be written down: then the work that found it isn't done either, and is tried again.
export async function alertPerson(sb, kind, ref, lines = []) {
  console.error("payment_needs_person", kind, ref);
  const row = { id: `${kind}:${ref}`, kind, ref, lines, needs_person: !TELLS.has(kind), ...(TELLS.has(kind) ? { state: "closed", closed_at: new Date().toISOString(), closed_note: "for information" } : {}) };
  const { data, error } = await sb.from("payment_cases").insert(row).select("*").single();
  if (error?.code === "23505") return; // already a case; its email has its own retries
  if (error) throw error;
  await sendCase(sb, data);
}

// The problem went away by itself (the buyer came back, the next try worked).
export async function closeCase(sb, kind, ref, note) {
  const { error } = await sb.from("payment_cases").update({ state: "closed", closed_at: new Date().toISOString(), closed_note: note }).eq("id", `${kind}:${ref}`).eq("state", "open");
  if (error) console.error("payment_case_close", kind, error.code);
}

// Every open case of one kind about one payment, when the payment stands first in its reference ("ch_1:200").
export async function closeCasesAbout(sb, kind, first, note) {
  const { data, error } = await sb.from("payment_cases").select("ref").eq("kind", kind).eq("state", "open");
  if (error) { console.error("payment_case_close", kind, error.code); return; }
  for (const c of data || []) if (c.ref === first || String(c.ref).startsWith(`${first}:`)) await closeCase(sb, kind, c.ref, note);
}

// Emails that were never accepted, oldest first.
export async function resendCases(sb, limit = 25) {
  const { data, error } = await sb.from("payment_cases").select("*").is("notified_at", null).lte("next_notify_at", new Date().toISOString()).order("next_notify_at").limit(limit);
  if (error) throw error;
  let sent = 0;
  for (const c of data || []) if (await sendCase(sb, c)) sent++;
  return { waiting: (data || []).length, sent };
}
