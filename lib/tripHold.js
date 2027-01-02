// May this saved trip be sold or opened? One name for the answer, so the payment code is the same on every branch.
// -> null (yes) | { reason, message, included? }
export { liveTripHold as tripHold } from "./liveTripCheck";

// The key a guest's purchased trip is saved under. It is kept with the purchase, because it holds the buyer's own "one way"; an older
// purchase has none, and then nobody said. The earlier version of the site works its own key out and isn't disturbed by this one.
import { checkoutKeyFromAnswers } from "./checkoutKey";
export const keyForPurchase = (trip) => trip.checkout_key || checkoutKeyFromAnswers(trip);
