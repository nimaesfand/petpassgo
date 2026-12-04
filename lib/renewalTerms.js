// Pet Vault's auto-renewal terms (Cal. Bus. & Prof. Code 17602). One wording, used by the
// consent box above every "start Pet Vault" button, by the server that refuses checkout
// without it, and by the stored consent record. Bump the version if the wording changes.
import { PRICES } from "./pricing";

export const RENEWAL_TERMS_VERSION = "pet-vault-renewal-2026-12-04";

export const RENEWAL_TERMS = `Start Pet Vault at ${PRICES.member} a month. It renews every month until I cancel, and I can cancel anytime online in my account.`;

export const RENEWAL_BLOCKED = "Tick the box to agree to Pet Vault's monthly renewal. Checkout stays closed until you do.";

// Sent with a checkout that starts Pet Vault, only when the box was ticked.
export function renewalFields(ticked) {
  return ticked ? { renewal_consent: true, renewal_terms_version: RENEWAL_TERMS_VERSION } : {};
}

export function renewalAccepted(body) {
  return body?.renewal_consent === true && body?.renewal_terms_version === RENEWAL_TERMS_VERSION;
}
