// The refund, renewal and cancellation wording a purchase is made under. The Terms show exactly these sentences, and every purchase keeps the
// whole text and its version with its own record (purchase_attempts, which can't be changed afterwards) and the version on the payment.
// A change in any sentence needs a new version: lib/purchasePolicy.test.mjs refuses a changed text under an old version.
// The version says which text it is. It doesn't say that the text was approved or published.
export const POLICY_VERSION = "purchase-terms-3";
// The day these Terms are published, as the page shows it. Set it to the real day in the commit that is published.
export const TERMS_UPDATED = "January 4, 2027";

export const VAULT_RENEWS = "Pet Vault is $6.99 USD per month and renews each month until you cancel. You can cancel online at any time from account Billing. You do not have to call. You keep access until the end of the billing period you've paid for, and you won't be charged again. Canceling doesn't refund the month you're in. Section 7.3 says when you can ask for a refund.";
export const PASS_REFUNDS = "Except under the Guarantee, section 7.7, or where the law requires a refund, Travel Pass fees aren't refundable once the Travel Pass has been delivered. We may issue other refunds at our discretion. One of those refunds doesn't create a right to another.";
export const VAULT_REFUNDS = {
  intro: "Pet Vault fees are not covered by the Guarantee. You can ask for a full refund of a Pet Vault charge within seven days of that charge. This applies to your first Pet Vault charge and to each renewal.",
  items: [
    "The account holder or the person who paid can ask. Email support@petpassgo.com. Before we refund anything, we check that the purchase is yours. The refund goes back to the original payment method, and your bank may take a few days to show it.",
    "When a full refund of the Pet Vault month you're in goes through, the access that charge paid for ends and that subscription doesn't renew.",
    "A refund for an earlier month, or for a payment made twice, doesn't end time you've paid for separately.",
    "If you were charged twice or by mistake, or you paid and didn't get access, tell us at any time. The seven days don't apply.",
    "If the same charge included a Travel Pass, sections 7.1 and 7.2 decide about the Travel Pass.",
    "Pet Vault is open for the time you've paid for. If a renewal payment hasn't gone through when that time ends, Pet Vault pauses until it does. A renewal is usually charged within a few hours after your month ends, so a short pause is normal. You don't need to buy Pet Vault again.",
    "In every case your account, pets, records and your pet's basic finder contact stay.",
    "Nothing in this section limits a refund or another right the law gives you.",
  ],
};
export const TERMS_CHANGES = "We may update these Terms. The effective date is at the top of this page. If a change is material, we will tell you by email or in the app at least 14 full days before it takes effect for you. A purchase keeps the refund and cancellation terms that were shown when you made it. If newer terms give you more, you get the newer ones. For a Pet Vault you already have, changed terms apply from the first renewal that begins at least 14 full days after we've told you, and you can cancel before then. If you keep using the Service after a change takes effect for you, you accept the updated Terms. Nothing here takes away a right the law gives you.";
export const POLICY_TEXT = [`Pet Vault: ${VAULT_RENEWS}`, `Travel Pass refunds (7.2): ${PASS_REFUNDS}`, `Pet Vault refunds (7.3): ${VAULT_REFUNDS.intro}`, ...VAULT_REFUNDS.items.map((x) => `- ${x}`), `Changes to the Terms (14): ${TERMS_CHANGES}`].join("\n");
