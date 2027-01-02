// May this message leave the preview? Only with one single recipient, and only if it is exactly the address set for the email test.
// Anything that could add a second reader (a list, a copy, a name in front, another header) keeps it inside.
const ONE = /^[a-z0-9._-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/; // no "+", no comma, no spaces, no name
export const testAddress = (env) => { const a = String(env?.TEST_EMAIL_TO || "").trim().toLowerCase(); return ONE.test(a) ? a : null; };

export function allowedRecipient(mail, env) {
  const only = testAddress(env);
  if (!only || !/^re_\w{8,}$/.test(String(env.TEST_EMAIL_KEY || ""))) return false;
  const to = Array.isArray(mail?.to) ? mail.to : [mail?.to];
  if (to.length !== 1 || typeof to[0] !== "string" || to[0].trim().toLowerCase() !== only) return false;
  return !["cc", "bcc", "headers"].some((k) => mail[k] != null && !(Array.isArray(mail[k]) && !mail[k].length));
}
