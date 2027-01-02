// Every hour: catch up with Stripe, finish what is open, and tell a person about the rest. It covers messages that never arrived: payments,
// renewals, failed cards, cancellations, refunds and disputes. Each part keeps its place in the database, so a run that is cut off goes on
// from there the next time.
import { stripe, syncMembership } from "./stripeServer";
import { isPaid, settleReturned, userIdByEmail } from "./guestCheckout";
import { addTasks, doDue, eventTask, EVENTS, reopenTasks, sessionTask } from "./paymentTasks";
import { alertPerson, closeCase, resendCases } from "./paymentAlert";

const HOUR = 3600, now = () => Math.floor(Date.now() / 1000), PAGES = 20, UNFINISHED_MS = 2 * HOUR * 1000;

async function cursor(sb, name) { const { data, error } = await sb.from("payment_cursors").select("value").eq("name", name).maybeSingle(); if (error) throw error; return data?.value || {}; }
async function keep(sb, name, value) { const { error } = await sb.from("payment_cursors").upsert({ name, value, updated_at: new Date().toISOString() }); if (error) throw error; }

// Stripe keeps messages for 30 days and lists the newest first. One stretch of time is read page by page; the next stretch starts only when
// this one is read to its end, with an hour of overlap.
async function readMessages(sb, until) {
  let c = await cursor(sb, "events"), added = 0;
  if (!c.to) c = { from: c.from || now() - 29 * 24 * HOUR, to: now() - 120, after: null }; // the last two minutes are still arriving
  for (let page = 0; page < PAGES && Date.now() < until; page++) {
    const r = await stripe().events.list({ types: EVENTS, created: { gte: c.from, lte: c.to }, limit: 100, ...(c.after ? { starting_after: c.after } : {}) });
    // What the site finished before tasks existed is not done again.
    const { data: old, error } = r.data.length ? await sb.from("stripe_events").select("id").in("id", r.data.map((e) => e.id)) : { data: [] };
    if (error) throw error;
    const known = new Set((old || []).map((x) => x.id)), fresh = r.data.filter((e) => !known.has(e.id));
    await addTasks(sb, fresh.map(eventTask)); added += fresh.length;
    if (!r.has_more) { await keep(sb, "events", { from: c.to - HOUR }); return added; }
    c = { ...c, after: r.data[r.data.length - 1].id }; await keep(sb, "events", c);
  }
  return added;
}

// Finished payment pages of the last three days, asked for directly. It doesn't depend on which messages Stripe was told to send.
async function readPayments(sb, until) {
  const tasks = [];
  for await (const s of stripe().checkout.sessions.list({ status: "complete", created: { gte: now() - 72 * HOUR, lte: now() - HOUR }, limit: 100 })) {
    if (isPaid(s) && (s.metadata?.user_id || s.metadata?.guest_checkout_id)) tasks.push(sessionTask(s.id));
    if (Date.now() > until) break;
  }
  for (let i = 0; i < tasks.length; i += 100) await addTasks(sb, tasks.slice(i, i + 100));
  return tasks.length;
}

// Claims and saved passports that were started and never settled: cut off in the middle, or done by an earlier version that didn't write down
// whether everything arrived. Their own rows say so, however long ago the payment was, so this doesn't need the buyer or a message.
const STARTED = [["guest_checkouts", "claim", "claimed_user_id"], ["passport_drafts", "passport", "claimed_by"]], STOPPED_MS = 3 * 60000;
async function readStarted(sb, until) {
  let n = 0; const before = new Date(Date.now() - STOPPED_MS).toISOString();
  for (const [table, kind, who] of STARTED) for (let after = null; Date.now() < until;) {
    let q = sb.from(table).select("id").not("claimed_at", "is", null).lt("claimed_at", before).not(who, "is", null).is("finished_at", null).order("id").limit(100);
    if (after) q = q.gt("id", after);
    const { data, error } = await q;
    if (error) throw error;
    await reopenTasks(sb, (data || []).map((r) => ({ id: `${kind}:${r.id}`, kind, ref: r.id, data: {} }))); n += data?.length || 0;
    if ((data || []).length < 100) break; after = data[data.length - 1].id;
  }
  return n;
}

// Members whose paid time has run out or whose card failed: asked at Stripe one by one, in order, a part each run.
async function readMembers(sb, until) {
  const c = await cursor(sb, "members"); let after = c.after || null, looked = 0;
  while (Date.now() < until) {
    let q = sb.from("memberships").select("user_id").not("stripe_subscription_id", "is", null).in("status", ["active", "past_due"]).order("user_id").limit(25);
    if (after) q = q.gt("user_id", after);
    const { data, error } = await q;
    if (error) throw error;
    for (const m of data || []) { try { await syncMembership(sb, m.user_id); } catch (e) { console.error("member check", e?.code || e?.message); await alertPerson(sb, "check_failed", `member:${m.user_id}`, ["This person's Pet Vault couldn't be compared with Stripe. Nothing was changed."]); } looked++; after = m.user_id; await keep(sb, "members", { after }); }
    if ((data || []).length < 25) { await keep(sb, "members", {}); break; }
  }
  return looked;
}

// Paid, and not on any account. With an account for that email it is added again; without one a person helps the buyer. The case closes by itself once they do.
async function unfinished(sb) {
  let from = 0, open = 0, settled = 0; const late = new Date(Date.now() - UNFINISHED_MS).toISOString();
  for (;;) {
    const { data, error } = await sb.from("guest_checkouts").select("id,email,paid_at,stripe_checkout_session_id,stripe_invoice_id,stripe_payment_intent_id").is("claimed_at", null).is("finished_at", null).not("paid_at", "is", null).lt("paid_at", late).order("paid_at").order("id").range(from, from + 99);
    if (error) throw error;
    for (const r of data || []) { if (await settleReturned(sb, r).catch(() => false)) { settled++; continue; } if (await userIdByEmail(sb, r.email).catch(() => null)) { await reopenTasks(sb, [{ id: `claim:${r.id}`, kind: "claim", ref: r.id, data: {} }]); continue; } await alertPerson(sb, "unfinished", r.stripe_checkout_session_id || r.id, ["It was paid more than two hours ago and has no account yet. Email the buyer, or refund it in Stripe."]); open++; }
    if ((data || []).length < 100) break; from += 100 - settled; settled = 0;
  }
  const { data: cases, error } = await sb.from("payment_cases").select("ref").eq("kind", "unfinished").eq("state", "open").limit(200);
  if (error) throw error;
  for (const c of cases || []) { const { data: g } = await sb.from("guest_checkouts").select("finished_at").eq("stripe_checkout_session_id", c.ref).maybeSingle(); if (g?.finished_at) await closeCase(sb, "unfinished", c.ref, "the buyer made an account"); }
  return open;
}

// ms: how long this run may take. Each part stands alone: one that fails doesn't stop the others, and a person hears about it.
export async function paymentCheck(sb, ms = 45000) {
  const end = Date.now() + ms, out = {};
  const part = async (name, share, run) => { try { out[name] = await run(Math.min(end, Date.now() + ms * share)); } catch (e) { out[name] = "failed"; console.error("payment check", name, e?.code || e?.message); await alertPerson(sb, "check_failed", `${name}:${new Date().toISOString().slice(0, 10)}`, [`Part: ${name}. It is tried again every hour.`]).catch(() => {}); } };
  await part("messages", 0.3, (t) => readMessages(sb, t));
  await part("payments", 0.15, (t) => readPayments(sb, t));
  await part("started", 0.1, (t) => readStarted(sb, t));
  await part("tasks", 0.3, (t) => doDue(sb, t));
  await part("members", 0.2, (t) => readMembers(sb, t));
  await part("unfinished", 0.1, () => unfinished(sb));
  await part("emails", 0.1, () => resendCases(sb));
  return out;
}
