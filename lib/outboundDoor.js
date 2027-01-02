// On a preview nothing leaves for the outside world except the test database and Stripe's test mode. Email is caught and kept in the test
// database (captured_mail) instead of being sent. Everything else is refused: wallet pushes, flight lookups, AI, analytics and web pages.
// One address can be let through for the email test: TEST_EMAIL_TO, with a key of its own in TEST_EMAIL_KEY. A message goes out only if that
// address is its one and only recipient. Every other message, and every message while either setting is missing, is only kept.
// Never active in production.
import { allowedRecipient } from "./testRecipient.mjs";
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
  const r = await real(`${database}/rest/v1/captured_mail`, { method: "POST", headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json", Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ id: key, recipient: to, subject: mail.subject || "", body: mail.text || mail.html || "" }) });
  if (!r.ok) return new Response(JSON.stringify({ message: "not captured" }), { status: 500 });
  if (!allowedRecipient(mail, env)) return new Response(JSON.stringify({ id: `captured-${key}` }), { status: 200, headers: { "content-type": "application/json" } });
  // Kept first, then sent, and only with the fields a plain message has. The sender and the words come from the app; the address was checked.
  const { from, subject, text, html, reply_to } = mail;
  return real(SEND, { method: "POST", headers: { Authorization: `Bearer ${env.TEST_EMAIL_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `release-test-${key}`.slice(0, 256) }, body: JSON.stringify({ from, to: [env.TEST_EMAIL_TO.trim()], subject: `[TEST] ${subject || ""}`, text, ...(html ? { html } : {}), ...(reply_to ? { reply_to } : {}) }) });
}
