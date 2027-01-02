// What we owe each message from Stripe. It is written down before the work starts and closed only when the work is done, so a crash, an outage
// or a stopped check leaves it open and it is picked up again. Only Stripe's reference numbers are kept: the work always asks Stripe afresh.
import { stripe, syncSubscription, userIdForCustomer } from "./stripeServer";
import { fulfilSession } from "./fulfil";
import { sendPurchaseConfirmation } from "./purchaseEmail";
import { endAttempt } from "./paymentPage";
import { applyRefund, invoiceSubscription } from "./refunds";
import { alertPerson, closeCase } from "./paymentAlert";
import { claimGuestCheckout, resumeClaim, userIdByEmail } from "./guestCheckout";
import { claimDraft } from "./passportClaim";
import { chargeRenewal } from "./renewal";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);
export const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed", "charge.refunded", "refund.updated", "refund.failed", "charge.dispute.created"];
const LEASE_SECONDS = 120;

export const eventTask = (e) => ({ id: `event:${e.id}`, kind: e.type, ref: idOf(e.data.object), data: /^(charge\.dispute|refund)\./.test(e.type) ? { charge: idOf(e.data.object.charge) } : {} });
export const sessionTask = (id) => ({ id: `session:${id}`, kind: "checkout.session.completed", ref: id, data: { missed: true } });

// A guest's claim or a saved passport that was started and isn't settled. One task each, opened again for as long as that is so.
export async function reopenTasks(sb, tasks) {
  if (!tasks.length) return;
  await addTasks(sb, tasks);
  const { error } = await sb.from("payment_tasks").update({ state: "open", done_at: null, next_at: new Date().toISOString() }).in("id", tasks.map((t) => t.id)).eq("state", "done");
  if (error) throw error;
}

// Adds the ones that aren't there yet. A task that is there, open or done, is left alone.
export async function addTasks(sb, tasks) {
  if (!tasks.length) return;
  const { error } = await sb.from("payment_tasks").upsert(tasks, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw error;
}

async function recordRenewal(sb, inv) {
  if (inv.billing_reason !== "subscription_cycle" || inv.status !== "paid") return;
  const userId = await userIdForCustomer(sb, idOf(inv.customer));
  if (!userId) return;
  const { error } = await sb.from("purchases").insert({ user_id: userId, kind: "membership_renewal", amount_cents: inv.amount_paid ?? null, currency: inv.currency || "usd", stripe_invoice_id: inv.id, receipt_url: inv.hosted_invoice_url || null });
  if (error && error.code !== "23505") throw error;
}

async function work(sb, t) {
  switch (t.kind) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const known = t.data?.missed ? await sb.from("purchases").select("id").eq("stripe_checkout_session_id", t.ref).maybeSingle() : null;
      if (known?.error) throw known.error;
      const session = await stripe().checkout.sessions.retrieve(t.ref), r = await fulfilSession(sb, session);
      if (r.state === "busy") throw new Error("this purchase is still being finished");
      if (t.data?.missed && r.paid && r.state === "done" && !known.data && session.metadata?.user_id) await alertPerson(sb, "repaired", t.ref, ["Stripe's message about it never reached the site. If this happens more than once, check the webhook in Stripe."]);
      return;
    }
    case "checkout.session.async_payment_failed": { const s = await stripe().checkout.sessions.retrieve(t.ref); if (s.metadata?.attempt_id && s.payment_status === "unpaid") await endAttempt(sb, s.metadata.attempt_id, "closed"); return; } // nothing was paid: they may try again
    // The message only says "look again": what is stored always comes from Stripe as it is now.
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = await stripe().subscriptions.retrieve(t.ref), r = await syncSubscription(sb, sub);
      // A new month has begun: it is charged now, not an hour later, and our record follows what came of it.
      if (r.userId && (await chargeRenewal(sub))) await syncSubscription(sb, await stripe().subscriptions.retrieve(t.ref), r.userId);
      return;
    }
    case "invoice.paid":
    case "invoice.payment_failed": {
      const inv = await stripe().invoices.retrieve(t.ref), sub = invoiceSubscription(inv);
      if (sub) await syncSubscription(sb, await stripe().subscriptions.retrieve(sub));
      await recordRenewal(sb, inv); return;
    }
    case "receipt": await sendPurchaseConfirmation(sb, await stripe().checkout.sessions.retrieve(t.ref), { again: true }); return;
    case "charge.refunded": return applyRefund(sb, t.ref);
    case "refund.updated":
    case "refund.failed": return t.data?.charge ? applyRefund(sb, t.data.charge) : undefined; // a refund of something that isn't a charge isn't ours
    case "claim": {
      const { data: row, error } = await sb.from("guest_checkouts").select("*").eq("id", t.ref).maybeSingle();
      if (error) throw error;
      if (!row?.paid_at || row.finished_at) return;
      const session = await stripe().checkout.sessions.retrieve(row.stripe_checkout_session_id);
      // A try that failed opened it again. Its account is there, so the buyer doesn't have to come back for the next one.
      const uid = row.claimed_at ? null : await userIdByEmail(sb, row.email);
      if (!row.claimed_at && !uid) return; // no account yet: a person hears about it (paymentCheck)
      const r = row.claimed_at ? await resumeClaim(sb, row.id, session) : await claimGuestCheckout(sb, row, uid, session);
      if (r?.busy) throw new Error("this purchase is still being finished");
      return;
    }
    case "passport": {
      const { data: d, error } = await sb.from("passport_drafts").select("*").eq("id", t.ref).maybeSingle();
      if (error) throw error;
      if (!d?.claimed_by || d.finished_at) return;
      const r = await claimDraft(sb, { id: d.claimed_by }, d);
      if (r.status === 503 || r.status === 423) throw new Error("this passport isn't all there yet");
      return; // without Pet Vault it waits: the next check opens this again
    }
    case "charge.dispute.created": await alertPerson(sb, "disputed", t.data?.charge || t.ref, ["Answer it in Stripe before its deadline. The customer's access was not changed."]); return;
  }
}

// Does one task that this worker holds. A failure leaves it open, with its next try written down.
// -> "done" | "failed" | "waiting" (nothing wrong, looked at again later) | "later" (another worker has it now, and closes it)
export async function doTask(sb, t) {
  // Every result is only saved by the worker that still holds the task: a slower one must not close, reopen or delay what a later one took.
  const mine = (set) => sb.from("payment_tasks").update({ ...set, lease_until: null }).eq("id", t.id).eq("attempts", t.attempts).eq("state", "open").select("id");
  let r;
  try { r = await work(sb, t); } catch (e) {
    console.error("payment task", t.kind, t.ref, e?.code || e?.message);
    const wait = Math.min(6 * 60, 2 ** Math.min(t.attempts, 9)) * 60000;
    const { data, error } = await mine({ last_error: String(e?.code || e?.message || "failed").slice(0, 200), next_at: new Date(Date.now() + wait).toISOString() });
    if (error) console.error("payment task save", error.code);
    else if (!data?.length) return "later";
    if (t.attempts >= 3) await alertPerson(sb, "task_stuck", t.ref, [`Step: ${t.kind}. It has failed ${t.attempts} times and is still tried again.`]).catch(() => {});
    return "failed";
  }
  const { data, error } = await mine(r?.again ? { next_at: new Date(Date.now() + r.again).toISOString(), last_error: null } : { state: "done", done_at: new Date().toISOString(), last_error: null });
  if (error) { console.error("payment task close", error.code); return "failed"; } // done twice is harmless, forgotten isn't
  if (!data?.length) return "later";
  if (r?.again) return "waiting";
  if (t.attempts >= 3) await closeCase(sb, "task_stuck", t.ref, "finished by a later try");
  return "done";
}

const take = async (sb, id, limit) => { const { data, error } = await sb.rpc("take_payment_tasks", { p_id: id, p_limit: limit, p_seconds: LEASE_SECONDS }); if (error) throw error; return data || []; };

// The message that just arrived. -> what doTask says, or "later" when another worker has it
export async function doNow(sb, task) {
  await addTasks(sb, [task]);
  const [mine] = await take(sb, task.id, 1);
  if (mine) return doTask(sb, mine);
  const { data, error } = await sb.from("payment_tasks").select("state").eq("id", task.id).maybeSingle();
  if (error) throw error;
  return data?.state === "done" ? "done" : "later";
}

// Everything that is due, until there is nothing left or the time is up. The rest stays due for the next run.
export async function doDue(sb, until) {
  let done = 0, failed = 0;
  while (Date.now() < until) { const [t] = await take(sb, null, 1); if (!t) break; if ((await doTask(sb, t)) === "failed") failed++; else done++; }
  return { done, failed };
}
