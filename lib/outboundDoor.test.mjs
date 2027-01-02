// On a preview, email reaches one address and nobody else. The real door, with a made-up network under it. Made-up addresses.
import test from "node:test";
import assert from "node:assert/strict";
import { installDoor } from "./outboundDoor.js";
import { envProblems } from "./envGuard.mjs";

const ME = "one.person@example.test", env = { NEXT_PUBLIC_SUPABASE_URL: "https://db.example.test", SUPABASE_SERVICE_ROLE_KEY: "k", TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_synthetic123", TEST_EMAIL_MESSAGE: "receipt-cs_test_Synthetic1" };
const N1 = env.TEST_EMAIL_MESSAGE, S = "Thank you! Your PetPassGo receipt";
let out = [], kept = [], keepFails = false, rows = {}, provider = () => new Response(JSON.stringify({ id: "sent" }), { status: 200 });
// The made-up database has what the real one has: one row per message, and one place for a real one.
globalThis.fetch = async (u, i) => {
  if (!String(u).startsWith("https://db.example.test")) { out.push({ u: String(u), i }); return provider(); }
  const q = new URL(u).searchParams, id = q.get("id")?.slice(3), from = q.get("send_state")?.slice(3);
  if (!i.method) return new Response(JSON.stringify(rows[id] ? [rows[id]] : []));
  const b = JSON.parse(i.body); if (i.method === "POST") { kept.push(b); if (keepFails) return new Response("", { status: 500 }); rows[b.id] ||= { ...b, send_state: "kept" }; return new Response("", { status: 201 }); }
  if (rows[id]?.send_state !== from) return new Response("[]"); if (b.send_state === "sending" && Object.values(rows).some((r) => ["sending", "sent", "uncertain"].includes(r.send_state))) return new Response("{}", { status: 409 });
  Object.assign(rows[id], b); return new Response(JSON.stringify([rows[id]]));
};
installDoor(env);
const send = async (mail, url = "https://api.resend.com/emails", method = "POST", again = false, key = N1) => { out = []; kept = []; if (!again) rows = {}; const r = await fetch(url, { method, headers: { Authorization: "Bearer captured", "Idempotency-Key": key }, body: JSON.stringify({ from: "PetPassGo <x@example.test>", subject: S, text: "t", ...mail }) }); return { status: r.status, id: (await r.json().catch(() => ({}))).id }; };

test("the one address gets it: kept first, sent once, marked as a test, with the test's own key", async () => {
  for (const to of [ME, [ME], " One.Person@Example.test "]) { const r = await send({ to }); assert.equal(r.id, "sent"); assert.equal(kept.length, 1); assert.equal(out.length, 1); const b = JSON.parse(out[0].i.body); assert.deepEqual([b.to, b.subject], [[ME], `[TEST] ${S}`]); assert.equal(out[0].i.headers.Authorization, "Bearer re_synthetic123"); }
});
test("one real message and no more: the same one again, or another one for the same address, is only kept", async () => {
  await send({ to: ME }); assert.equal(out.length, 1); const same = await send({ to: ME }, undefined, undefined, true); assert.deepEqual([out.length, same.status, rows[N1].send_state], [0, 200, "sent"]);
  rows = { other: { id: "other", send_state: "sent" } }; const next = await send({ to: ME }, undefined, undefined, true); assert.deepEqual([out.length, next.status, rows[N1].send_state], [0, 200, "kept"]);
});
test("nobody knows whether it went out: it isn't sent again until someone has looked; a clear no frees the place", async () => {
  const was = provider; for (const p of [() => { throw new Error("cut off"); }, () => new Response("bad gateway", { status: 502 }), () => new Response("{}", { status: 200 }), () => new Response("{}", { status: 429 })]) { provider = p; const r = await send({ to: ME }); assert.deepEqual([r.status, rows[N1].send_state, out.length], [503, "uncertain", 1]); provider = was; const again = await send({ to: ME }, undefined, undefined, true); assert.deepEqual([again.status, out.length], [503, 0]); }
  provider = () => new Response(JSON.stringify({ message: "domain not verified" }), { status: 403 }); assert.equal((await send({ to: ME })).status, 403); assert.equal(rows[N1].send_state, "refused"); provider = was;
});
test("nobody else ever gets one: another address, two readers, a copy, a name, a near miss", async () => {
  for (const m of [{ to: "customer@example.test" }, { to: "support@petpassgo.com" }, { to: [ME, "customer@example.test"] }, { to: `${ME}, customer@example.test` }, { to: `Me <${ME}>` }, { to: "one.person+x@example.test" }, { to: `${ME}.evil.test` }, { to: `x${ME}` }, { to: ME, cc: "customer@example.test" }, { to: ME, bcc: ["customer@example.test"] }, { to: ME, headers: { Bcc: "customer@example.test" } }, { to: [] }, { to: null }, { to: { a: ME } }]) { const r = await send(m); assert.equal(out.length, 0, JSON.stringify(m)); assert.equal(r.status, 200); assert.match(r.id, /^captured-/); assert.equal(kept.length, 1); }
});
test("the right address isn't enough: any message but the one named is only kept", async () => {
  for (const [key, m] of [["receipt-cs_test_Synthetic2", {}], [`${N1}x`, {}], ["payment-case-1", {}], ["finish-1", {}], [N1, { subject: "Your magic link" }], [N1, { subject: "" }], [N1.toUpperCase(), {}]]) { const r = await send({ to: ME, ...m }, undefined, undefined, false, key); assert.deepEqual([out.length, kept.length, r.status], [0, 1, 200], key); assert.match(r.id, /^captured-/); }
});
test("batches, reading mail and everything else outside are refused", async () => {
  for (const [u, method] of [["https://api.resend.com/emails/batch", "POST"], ["https://api.resend.com/emails/receiving/1", "POST"], ["https://api.resend.com/emails", "PUT"], ["https://api.resend.com/emails?x=1", "POST"]]) { assert.equal((await send({ to: ME }, u, method)).status, 403, u); assert.equal(out.length, 0); }
  await assert.rejects(fetch("https://example.com/")); await assert.rejects(fetch("https://api.resend.com.evil.test/emails")); assert.equal(out.length, 0);
});
test("if it can't be kept it isn't sent; without the key or the address nothing is sent", async () => {
  keepFails = true; assert.equal((await send({ to: ME })).status, 500); assert.equal(out.length, 0); keepFails = false;
  for (const o of [{ TEST_EMAIL_KEY: undefined }, { TEST_EMAIL_KEY: "captured" }, { TEST_EMAIL_TO: undefined }, { TEST_EMAIL_TO: "a@b.test,c@d.test" }, { TEST_EMAIL_TO: "*@example.test" }, { TEST_EMAIL_MESSAGE: undefined }, { TEST_EMAIL_MESSAGE: "receipt-*" }, { TEST_EMAIL_MESSAGE: "receipt-cs_live_Synthetic1" }]) { const was = { ...env }; Object.assign(env, o); await send({ to: ME }); assert.equal(out.length, 0, JSON.stringify(o)); Object.assign(env, was); }
});
test("the settings: a list or a pattern stops the preview, and production refuses both", () => {
  const p = (o) => envProblems({ VERCEL_ENV: "preview", ...o }).filter((x) => /TEST_EMAIL/.test(x)).length;
  assert.deepEqual([p({}), p({ TEST_EMAIL_TO: ME }), p({ TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_x" }), p({ TEST_EMAIL_TO: "a@b.test, c@d.test" }), p({ TEST_EMAIL_KEY: "re_x" }), p({ TEST_EMAIL_MESSAGE: N1 }), p({ TEST_EMAIL_MESSAGE: "receipt-cs_test_a,receipt-cs_test_b" })], [0, 0, 0, 1, 1, 0, 1]);
  assert.equal(envProblems({ VERCEL_ENV: "production", TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_x", TEST_EMAIL_MESSAGE: N1 }).length, 3);
});
