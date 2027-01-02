// The fingerprint of a trip's itinerary: what was checked before a payment page was made, and what has to be the same when it is opened.
// Also the conditions that make "open this trip" change nothing if the trip was edited a moment earlier.
import { createHash } from "node:crypto";

export const BOUND = ["origin", "destination", "airline", "travel_date", "return_date", "flight_number", "return_flight_number", "animal_type", "role", "service_kind", "connecting", "second_airline", "pet_travel", "pet_count", "checkout_key",
  "trip_shape", "operating_airline", "return_operating_airline"]; // the last three exist once PROPOSED_004 is applied
const plain = (v) => (v === undefined || v === null || v === "" || v === false ? null : v === true ? "true" : String(v));

// Flights as plain values in a fixed order, so the same list always gives the same text.
const legs = (v) => (Array.isArray(v) && v.length ? v.map((l) => Object.keys(l || {}).sort().filter((k) => plain(l[k]) !== null).map((k) => [k, plain(l[k])])) : null);

export function tripPrint(trip) {
  const t = { ...(trip || {}), pet_count: trip?.pet_count || 1 }; // the database fills in 1 when nobody said
  return createHash("sha256").update(JSON.stringify([...BOUND.map((k) => plain(k.endsWith("_date") && t[k] ? String(t[k]).slice(0, 10) : t[k])), legs(t.segments), legs(t.return_segments)])).digest("hex").slice(0, 32);
}

// Only a row that still holds exactly this itinerary is changed. trip is the whole row as it was read; a column the database doesn't have is skipped.
export function whileUnchanged(query, trip) {
  let q = query;
  for (const k of BOUND) if (k in trip) q = trip[k] === null ? q.is(k, null) : q.eq(k, trip[k]);
  for (const k of ["segments", "return_segments"]) if (k in trip) q = trip[k] === null ? q.is(k, null) : q.eq(k, JSON.stringify(trip[k]));
  return q;
}
