// The fingerprint of a trip's itinerary: what was checked before a payment page was made, and what has to be the same when it is opened.
// Also the conditions that make "open this trip" change nothing if the trip was edited a moment earlier.
import { createHash } from "node:crypto";

export const BOUND = ["origin", "destination", "airline", "travel_date", "return_date", "flight_number", "return_flight_number", "animal_type", "role", "service_kind", "connecting", "second_airline", "pet_travel", "pet_count", "checkout_key"];
const plain = (v) => (v === undefined || v === null || v === "" || v === false ? null : v === true ? "true" : String(v));

export function tripPrint(trip) {
  const t = trip || {};
  return createHash("sha256").update(JSON.stringify([...BOUND.map((k) => plain(k.endsWith("_date") && t[k] ? String(t[k]).slice(0, 10) : t[k])), t.segments?.length ? t.segments : null])).digest("hex").slice(0, 32);
}

// Only a row that still holds exactly this itinerary is changed.
export function whileUnchanged(query, trip) {
  let q = query;
  for (const k of BOUND) q = trip[k] === null || trip[k] === undefined ? q.is(k, null) : q.eq(k, trip[k]);
  return trip.segments ? q.not("segments", "is", null) : q.is("segments", null);
}
