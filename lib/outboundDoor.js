// On a preview nothing leaves for the outside world except the test database and Stripe's test mode. Email is caught and kept in the test
// database (captured_mail) instead of being sent. Everything else is refused: wallet pushes, flight lookups, AI, analytics and web pages.
// One message can be let through for the email test, to one address: TEST_EMAIL_TO, with a key of its own in TEST_EMAIL_KEY. It goes out only
// if that address is its one and only recipient, if it is the one receipt named in TEST_EMAIL_MESSAGE, and only while no other message has gone
// out. Everything else is only kept. With no message named, nothing goes out.
// If it isn't certain whether the message went out, nothing is sent again until a person has looked (captured_mail.send_state = 'uncertain').
// Never active in production.
import { allowedMessage } from "./testRecipient.mjs";
const MAIL = "https://api.resend.com/", SEND = "https://api.resend.com/emails";

export function installDoor(env = process.env) {
  if (globalThis.__ppgDoor) return;
  globalThis.__ppgDoor = true;
  const real = globalThis.fetch, database = new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin;
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url || input);
    let origin = ""; try { origin = new URL(url).origin; } catch { return real(input, init); } // a path inside the site
    if (origin === database || origin === "https://api.stripe.com") return real(input, init);
    if (url.startsWith(MAIL)) { // only "send one message" exists here: no batches, no reading of mail
      if (url !== SEND || String(init?.method || "GET").toUpperCase() !== "POST") return new Response(JSON.stringify({ message: "not available on a preview" }), { status: 403, headers: { "content-type": "application/json" } });
      return capture(real, env, database, init);
    }
    console.error("preview_door_refused", origin);
    throw new Error("this preview can't reach the outside world");
  };
}

async function capture(real, env, database, init) {
  const mail = JSON.parse(String(init?.body || "{}")), key = new Headers(init?.headers).get("idempotency-key") || crypto.randomUUID();
  const to = [].concat(mail.to || []).join(", ");
  // The word "refuse-mail" in an address stands for an email service that is down, so that failure can be tried too.
  if (/refuse-mail/.test(to) || env.PREVIEW_MAIL_DOWN === "true") return new Response(JSON.stringify({ message: "synthetic failure" }), { status: 503, headers: { "content-type": "application/json" } });
  const table = `${database}/rest/v1/captured_mail`, headers = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" }, answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const r = await real(table, { method: "POST", headers: { ...headers, Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ id: key, recipient: to, subject: mail.subject || "", body: mail.text || mail.html || "" }) });
  if (!r.ok) return answer(500, { message: "not captured" });
  const kept = () => answer(200, { id: `captured-${key}` });
  if (!allowedMessage(mail, key, env)) return kept();
  const row = `${table}?id=eq.${encodeURIComponent(key)}`, mark = (set, from) => real(`${row}&send_state=eq.${from}`, { method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify(set) });
  // The one place there is for a real message. The database gives it to one message only: a second one is refused by its unique index.
  const turn = await mark({ send_state: "sending" }, "kept");
  if (!turn.ok || !(await turn.json().catch(() => [])).length) {
    const now = await real(`${row}&select=send_state`, { headers }).then((x) => x.json()).catch(() => null);
    return ["sending", "uncertain"].includes(now?.[0]?.send_state) ? answer(503, { message: "it isn't certain whether this message went out: look before it is sent again" }) : kept();
  }
  // Kept first, then sent, and only with the fields a plain message has. The sender and the words come from the app; the address was checked.
  const { from, subject, text, html, reply_to } = mail;
  let sent = null;
  try { sent = await real(SEND, { method: "POST", headers: { Authorization: `Bearer ${env.TEST_EMAIL_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `release-test-${key}`.slice(0, 256) }, body: JSON.stringify({ from, to: [env.TEST_EMAIL_TO.trim()], subject: `[TEST] ${subject || ""}`, text, ...(html ? { html } : {}), ...(reply_to ? { reply_to } : {}) }) }); } catch { /* no answer: it may have gone out */ }
  const body = sent ? await sent.json().catch(() => null) : null;
  // A clear yes, a clear no (the service refused it, so nothing went out), or neither.
  const state = sent?.ok && body?.id ? "sent" : sent && sent.status >= 400 && sent.status < 500 && ![408, 409, 429].includes(sent.status) ? "refused" : "uncertain";
  await mark({ send_state: state, provider_id: body?.id || null, sent_at: new Date().toISOString() }, "sending").catch(() => null); // left at "sending" it isn't sent again either
  return state === "sent" ? answer(200, { id: body.id }) : answer(state === "refused" ? sent.status : 503, { message: state === "refused" ? body?.message || "refused" : "it isn't certain whether this message went out: look before it is sent again" });
}
