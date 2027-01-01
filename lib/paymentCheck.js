// Once a day: find payments that didn't turn into access, add the ones that can be added, and tell a person about the rest.
// It covers a payment whose message from Stripe never arrived at all, which nothing else would notice.
import { stripe } from "./stripeServer";
import { isPaid } from "./guestCheckout";
import { fulfilSession } from "./fulfil";
import { alertPerson } from "./paymentAlert";

const DAYS = 3, WAIT_MS = 2 * 3600 * 1000;
const age = (iso) => { const h = Math.floor((Date.now() - Date.parse(iso)) / 3600000); return h < 48 ? `${h} hours` : `${Math.floor(h / 24)} days`; };

export async function paymentCheck(sb) {
  const out = { looked: 0, added: 0, waiting: 0 };
  try {
    const recent = [];
    // A message normally arrives within seconds, so anything older than an hour without a record was missed.
    for await (const s of stripe().checkout.sessions.list({ status: "complete", created: { gte: Math.floor(Date.now() / 1000) - DAYS * 86400, lte: Math.floor(Date.now() / 1000) - 3600 }, limit: 100 })) { recent.push(s); if (recent.length >= 1000) break; }
    const paid = recent.filter((s) => isPaid(s) && (s.metadata?.user_id || s.metadata?.guest_checkout_id));
    out.looked = paid.length;
    for (const s of paid) {
      const guest = s.metadata.guest_checkout_id && !s.metadata.user_id;
      const { data, error } = guest
        ? await sb.from("guest_checkouts").select("paid_at").eq("id", s.metadata.guest_checkout_id).maybeSingle()
        : await sb.from("purchases").select("id").eq("stripe_checkout_session_id", s.id).maybeSingle();
      if (error) throw error;
      const known = guest ? !!data?.paid_at : !!data;
      // A guest purchase that is on file is run again too: that finishes one that was cut off, and does nothing to a finished one.
      if (known && !guest) continue;
      try { await fulfilSession(sb, s); if (!known) { out.added++; await alertPerson("repaired", s.id, ["Stripe's message about it never reached the site. If this happens more than once, check the webhook in Stripe."]); } }
      catch (e) { console.error("payment check", s.id, e?.message); await alertPerson("claim_failed", s.id, ["The daily check tried to add it and couldn't.", "Add it by hand."]); }
    }
  } catch (e) { console.error("payment check", e?.message); await alertPerson("check_failed", "daily", ["Look at the site's logs for \"payment check\"."]); }

  // Paid, but the buyer never made an account: a person helps them.
  const { data: open, error } = await sb.from("guest_checkouts").select("id,plan,paid_at,stripe_checkout_session_id").is("claimed_at", null).not("paid_at", "is", null).lt("paid_at", new Date(Date.now() - WAIT_MS).toISOString()).order("paid_at").limit(50);
  if (error) { console.error("payment check", error.message); await alertPerson("check_failed", "unfinished", ["The list of unfinished purchases couldn't be read."]); return out; }
  out.waiting = open?.length || 0;
  if (out.waiting) await alertPerson("unfinished", "daily-list", [
    `${out.waiting} paid ${out.waiting === 1 ? "purchase has" : "purchases have"} no account yet. Email the buyer, or refund them in Stripe.`, "",
    ...open.map((r) => `${r.stripe_checkout_session_id || r.id}: paid ${age(r.paid_at)} ago`),
  ]);
  return out;
}
