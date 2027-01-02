// May this message leave the preview? Only with one single recipient, and only if it is exactly the address set for the email test,
// and only if it is the one message named for the test: the receipt of one test payment (TEST_EMAIL_MESSAGE, e.g. receipt-cs_test_...).
// No message named, as now: nothing leaves.
// Anything that could add a second reader (a list, a copy, a name in front, another header) keeps it inside.
const ONE = /^[a-z0-9._-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/; // no "+", no comma, no spaces, no name
export const testAddress = (env) => { const a = String(env?.TEST_EMAIL_TO || "").trim().toLowerCase(); return ONE.test(a) ? a : null; };
export const RECEIPT_SUBJECT = "Thank you! Your PetPassGo receipt";
export const testMessage = (env) => { const m = String(env?.TEST_EMAIL_MESSAGE || ""); return /^receipt-cs_test_[A-Za-z0-9]{8,}$/.test(m) ? m : null; };

export function allowedMessage(mail, key, env) {
  const only = testAddress(env), message = testMessage(env);
  if (!message || key !== message || mail?.subject !== RECEIPT_SUBJECT) return false;
  if (!only || !/^re_\w{8,}$/.test(String(env.TEST_EMAIL_KEY || ""))) return false;
  const to = Array.isArray(mail?.to) ? mail.to : [mail?.to];
  if (to.length !== 1 || typeof to[0] !== "string" || to[0].trim().toLowerCase() !== only) return false;
  return !["cc", "bcc", "headers"].some((k) => mail[k] != null && !(Array.isArray(mail[k]) && !mail[k].length));
}
