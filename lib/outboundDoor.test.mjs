// On a preview, email reaches one address and nobody else. The real door, with a made-up network under it. Made-up addresses.
import test from "node:test";
import assert from "node:assert/strict";
import { installDoor } from "./outboundDoor.js";
import { envProblems } from "./envGuard.mjs";

const ME = "one.person@example.test", env = { NEXT_PUBLIC_SUPABASE_URL: "https://db.example.test", SUPABASE_SERVICE_ROLE_KEY: "k", TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_synthetic123" };
let out = [], kept = [], keepFails = false;
globalThis.fetch = async (u, i) => { if (String(u).startsWith("https://db.example.test")) { kept.push(JSON.parse(i.body)); return new Response("", { status: keepFails ? 500 : 201 }); } out.push({ u: String(u), i }); return new Response(JSON.stringify({ id: "sent" }), { status: 200 }); };
installDoor(env);
const send = async (mail, url = "https://api.resend.com/emails", method = "POST") => { out = []; kept = []; const r = await fetch(url, { method, headers: { Authorization: "Bearer captured", "Idempotency-Key": "n1" }, body: JSON.stringify({ from: "PetPassGo <x@example.test>", subject: "Hi", text: "t", ...mail }) }); return { status: r.status, id: (await r.json().catch(() => ({}))).id }; };

test("the one address gets it: kept first, sent once, marked as a test, with the test's own key", async () => {
  for (const to of [ME, [ME], " One.Person@Example.test "]) { const r = await send({ to }); assert.equal(r.id, "sent"); assert.equal(kept.length, 1); assert.equal(out.length, 1); const b = JSON.parse(out[0].i.body); assert.deepEqual([b.to, b.subject], [[ME], "[TEST] Hi"]); assert.equal(out[0].i.headers.Authorization, "Bearer re_synthetic123"); }
});
test("nobody else ever gets one: another address, two readers, a copy, a name, a near miss", async () => {
  for (const m of [{ to: "customer@example.test" }, { to: "support@petpassgo.com" }, { to: [ME, "customer@example.test"] }, { to: `${ME}, customer@example.test` }, { to: `Me <${ME}>` }, { to: "one.person+x@example.test" }, { to: `${ME}.evil.test` }, { to: `x${ME}` }, { to: ME, cc: "customer@example.test" }, { to: ME, bcc: ["customer@example.test"] }, { to: ME, headers: { Bcc: "customer@example.test" } }, { to: [] }, { to: null }, { to: { a: ME } }]) { const r = await send(m); assert.equal(out.length, 0, JSON.stringify(m)); assert.equal(r.status, 200); assert.match(r.id, /^captured-/); assert.equal(kept.length, 1); }
});
test("batches, reading mail and everything else outside are refused", async () => {
  for (const [u, method] of [["https://api.resend.com/emails/batch", "POST"], ["https://api.resend.com/emails/receiving/1", "POST"], ["https://api.resend.com/emails", "PUT"], ["https://api.resend.com/emails?x=1", "POST"]]) { assert.equal((await send({ to: ME }, u, method)).status, 403, u); assert.equal(out.length, 0); }
  await assert.rejects(fetch("https://example.com/")); await assert.rejects(fetch("https://api.resend.com.evil.test/emails")); assert.equal(out.length, 0);
});
test("if it can't be kept it isn't sent; without the key or the address nothing is sent", async () => {
  keepFails = true; assert.equal((await send({ to: ME })).status, 500); assert.equal(out.length, 0); keepFails = false;
  for (const o of [{ TEST_EMAIL_KEY: undefined }, { TEST_EMAIL_KEY: "captured" }, { TEST_EMAIL_TO: undefined }, { TEST_EMAIL_TO: "a@b.test,c@d.test" }, { TEST_EMAIL_TO: "*@example.test" }]) { const was = { ...env }; Object.assign(env, o); await send({ to: ME }); assert.equal(out.length, 0, JSON.stringify(o)); Object.assign(env, was); }
});
test("the settings: a list or a pattern stops the preview, and production refuses both", () => {
  const p = (o) => envProblems({ VERCEL_ENV: "preview", ...o }).filter((x) => /TEST_EMAIL/.test(x)).length;
  assert.deepEqual([p({}), p({ TEST_EMAIL_TO: ME }), p({ TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_x" }), p({ TEST_EMAIL_TO: "a@b.test, c@d.test" }), p({ TEST_EMAIL_KEY: "re_x" })], [0, 0, 0, 1, 1]);
  assert.equal(envProblems({ VERCEL_ENV: "production", TEST_EMAIL_TO: ME, TEST_EMAIL_KEY: "re_x" }).length, 2);
});
