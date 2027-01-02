// What we owe each message from Stripe. It is written down before the work starts and closed only when the work is done, so a crash, an outage
// or a stopped check leaves it open and it is picked up again. Only Stripe's reference numbers are kept: the work always asks Stripe afresh.
import { stripe, syncSubscription, userIdForCustomer } from "./stripeServer";
import { fulfilSession } from "./fulfil";
import { sendPurchaseConfirmation } from "./purchaseEmail";
import { endAttempt } from "./paymentPage";
import { applyRefund, invoiceSubscription } from "./refunds";
import { alertPerson, closeCase } from "./paymentAlert";

const idOf = (x) => (typeof x === "string" ? x : x?.id || null);
export const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed", "charge.refunded", "charge.dispute.created"];
const LEASE_SECONDS = 120;

export const eventTask = (e) => ({ id: `event:${e.id}`, kind: e.type, ref: idOf(e.data.object), data: e.type === "charge.dispute.created" ? { charge: idOf(e.data.object.charge) } : {} });
export const sessionTask = (id) => ({ id: `session:${id}`, kind: "checkout.session.completed", ref: id, data: { missed: true } });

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
    case "customer.subscription.deleted":
      await syncSubscription(sb, await stripe().subscriptions.retrieve(t.ref)); return;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const inv = await stripe().invoices.retrieve(t.ref), sub = invoiceSubscription(inv);
      if (sub) await syncSubscription(sb, await stripe().subscriptions.retrieve(sub));
      await recordRenewal(sb, inv); return;
    }
    case "receipt": await sendPurchaseConfirmation(sb, await stripe().checkout.sessions.retrieve(t.ref), { again: true }); return;
    case "charge.refunded": await applyRefund(sb, t.ref); return;
    case "charge.dispute.created": await alertPerson(sb, "disputed", t.data?.charge || t.ref, ["Answer it in Stripe before its deadline. The customer's access was not changed."]); return;
  }
}

// Does one task that this worker holds. -> true when it is done. A failure leaves it open, with its next try written down.
export async function doTask(sb, t) {
  try { await work(sb, t); } catch (e) {
    console.error("payment task", t.kind, t.ref, e?.code || e?.message);
    const wait = Math.min(6 * 60, 2 ** Math.min(t.attempts, 9)) * 60000;
    // Only if this worker still holds it: a slower one must not reopen or delay what a later one has taken.
    const { error } = await sb.from("payment_tasks").update({ last_error: String(e?.code || e?.message || "failed").slice(0, 200), next_at: new Date(Date.now() + wait).toISOString(), lease_until: null }).eq("id", t.id).eq("attempts", t.attempts).eq("state", "open");
    if (error) console.error("payment task save", error.code);
    if (t.attempts >= 3) await alertPerson(sb, "task_stuck", t.ref, [`Step: ${t.kind}. It has failed ${t.attempts} times and is still tried again.`]).catch(() => {});
    return false;
  }
  const { error } = await sb.from("payment_tasks").update({ state: "done", done_at: new Date().toISOString(), lease_until: null, last_error: null }).eq("id", t.id).eq("state", "open");
  if (error) { console.error("payment task close", error.code); return false; } // done twice is harmless, forgotten isn't
  if (t.attempts >= 3) await closeCase(sb, "task_stuck", t.ref, "finished by a later try");
  return true;
}

const take = async (sb, id, limit) => { const { data, error } = await sb.rpc("take_payment_tasks", { p_id: id, p_limit: limit, p_seconds: LEASE_SECONDS }); if (error) throw error; return data || []; };

// The message that just arrived. -> "done" | "later" (another worker has it) | "failed"
export async function doNow(sb, task) {
  await addTasks(sb, [task]);
  const [mine] = await take(sb, task.id, 1);
  if (mine) return (await doTask(sb, mine)) ? "done" : "failed";
  const { data, error } = await sb.from("payment_tasks").select("state").eq("id", task.id).maybeSingle();
  if (error) throw error;
  return data?.state === "done" ? "done" : "later";
}

// Everything that is due, until there is nothing left or the time is up. The rest stays due for the next run.
export async function doDue(sb, until) {
  let done = 0, failed = 0;
  while (Date.now() < until) { const [t] = await take(sb, null, 1); if (!t) break; if (await doTask(sb, t)) done++; else failed++; }
  return { done, failed };
}
