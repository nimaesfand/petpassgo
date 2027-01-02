// A secret link never reaches a measuring service. Made-up links.
import test from "node:test";
import assert from "node:assert/strict";
import { hasSecret, isPrivatePage, publicAddress } from "./privateLinks.js";

const S = "https://www.example.test", T = "k".repeat(32);
test("pages that open with a secret", () => {
  for (const p of ["/passport/keep", "/check/abc", "/vet-verify/abc", "/verify", "/unsubscribe"]) assert.equal(isPrivatePage(p), true, p);
  for (const p of ["/", "/passport/create", "/checkout", "/pet-vault", "/id/maple-b4af43", "/verified-vets"]) assert.equal(isPrivatePage(p), false, p);
});
test("the address others may know has no secret, and keeps the campaign", () => {
  for (const a of [`/passport/keep?t=${T}`, `/check/${T}?trip=1`, `/vet-verify/${T}`]) { assert.equal(publicAddress(S + a), `${S}/`); assert.equal(hasSecret(S + a), true); }
  assert.equal(publicAddress(`${S}/welcome?session_id=cs_live_${T}`), `${S}/welcome`); assert.equal(hasSecret(`${S}/welcome?session_id=cs_live_${T}`), true);
  assert.equal(publicAddress(`${S}/account?checkout=success&session_id=cs_live_${T}&utm_source=x`), `${S}/account?utm_source=x`);
  assert.equal(publicAddress(`${S}/login#access_token=${T}`), `${S}/login`); assert.equal(hasSecret(`${S}/login#access_token=${T}`), true);
  assert.equal(publicAddress(`${S}/?utm_source=g&gclid=1&email=a@b.test`), `${S}/?utm_source=g&gclid=1`); assert.equal(hasSecret(`${S}/?utm_source=g`), false); assert.equal(hasSecret(`${S}/login?email=a@b.test`), true);
  assert.equal(publicAddress("not an address"), ""); assert.equal(hasSecret("not an address"), true);
});
