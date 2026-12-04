// Server-side money checks for a trip (spec B1.1, B1.2; bugs 1-3).
// Every way of paying for a Travel Pass asks the same question the no-charge unlock asks.
import { loadTripPlan, isEasyTrip } from "./easyTrip.js";
import { fmtTripDate } from "./tripAccess.js";

export const INCLUDED_MSG = "This trip is included in Pet Vault.";
export const PAST_MSG = "This trip's travel date has passed, so it can't get a Travel Pass.";

export function pacificToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

export function tripIsPastDate(trip, today = pacificToday()) {
  return !!trip?.travel_date && String(trip.travel_date) < today;
}

// { included, past, unknown } for a stored-trip shape (a trips row, or cleanTrip() for guests).
export async function tripEligibility(sb, trip) {
  const past = tripIsPastDate(trip);
  const plan = await loadTripPlan(sb, trip);
  if (!plan) return { included: false, past, unknown: true };
  return { included: isEasyTrip(trip, plan), past, unknown: false };
}

// null when a Travel Pass can be bought, otherwise { status, error }.
export async function travelPassBlock(sb, trip) {
  if (tripIsPastDate(trip)) return { status: 409, error: PAST_MSG, past: true };
  const e = await tripEligibility(sb, trip);
  if (e.unknown) return { status: 503, error: "We couldn't check this trip right now. Please try again in a minute." };
  if (e.included) return { status: 409, error: INCLUDED_MSG, included: true };
  return null;
}

// "LAX → JFK, Dec 20, 2026" for Stripe, receipts and emails.
export function tripLabel(trip) {
  if (!trip) return "";
  const route = [trip.origin, trip.destination].filter(Boolean).join(" → ");
  const date = trip.travel_date ? fmtTripDate(trip.travel_date) : "";
  return [route, date].filter(Boolean).join(", ").slice(0, 120);
}
