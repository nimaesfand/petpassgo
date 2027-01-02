// May this saved trip be sold or opened? One name for the answer, so the payment code is the same on every branch.
// -> null (yes) | { reason, message, included? }
export { liveTripHold as tripHold } from "./liveTripCheck";

// The key a guest's purchased trip is saved under.
export { checkoutKeyFromAnswers as keyForPurchase } from "./checkoutKey";
