import test from "node:test";
import assert from "node:assert/strict";
import { mailAccepted } from "./mailAccepted.js";
test("only a message the service took counts as sent", () => { assert.equal(mailAccepted({ ok: true, id: "01a2" }), true); for (const r of [null, undefined, { ok: false, id: null, error: "email_not_configured" }, { ok: true, id: "captured-n1" }, { ok: false, status: 503, id: null }, { ok: true, id: null }]) assert.equal(mailAccepted(r), false, JSON.stringify(r)); });
