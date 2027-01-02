// A purchase keeps the wording it was made under. So a version always means one exact text.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { PASS_REFUNDS, POLICY_TEXT, POLICY_VERSION, TERMS_CHANGES, VAULT_REFUNDS, VAULT_RENEWS } from "./purchasePolicy.js";

const TEXTS = { "purchase-terms-1": "349c84ff71e53b2701ffceea04d16c68519317664ab71b8fdcdea2d801c44b82", "purchase-terms-2": "94a83d5b4ddbc5753d0d040a73376668baf1a8243ab479a502ff244ecaccb0c0", "purchase-terms-3": "5ec6ac245ccafb6d39bf635d664788e3f406d0d6ff985cb3eaff2d1e1b1823a4" };
test("the wording is the one this version stands for; a changed sentence needs a new version", () => assert.equal(createHash("sha256").update(POLICY_TEXT).digest("hex"), TEXTS[POLICY_VERSION]));
test("the Terms show these sentences and no others of their own", () => { const page = fs.readFileSync(new URL("../app/terms/page.js", import.meta.url), "utf8"); for (const k of ["{VAULT_RENEWS}", "{PASS_REFUNDS}", "{TERMS_CHANGES}", "{VAULT_REFUNDS.intro}", "VAULT_REFUNDS.items.map", "updated={TERMS_UPDATED}"]) assert.ok(page.includes(k), k); for (const x of [VAULT_RENEWS, PASS_REFUNDS, VAULT_REFUNDS.intro, TERMS_CHANGES, ...VAULT_REFUNDS.items]) assert.ok(POLICY_TEXT.includes(x)); });
