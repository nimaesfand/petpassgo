import { rulesRole, segmentsToStore } from "./segments";

const TRIP_TEXT = ["origin", "destination", "airline", "flight_number", "animal_type", "role", "return_flight_number", "service_kind", "second_airline", "pet_travel"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Whitelist the assessment answers into trip columns. Returns null if the trip is unusable.
export function cleanTrip(a) {
  if (!a || typeof a !== "object") return null;
  const t = {
    origin: a.origin, destination: a.destination, airline: a.airline, travel_date: a.date,
    flight_number: a.flight_number || null, animal_type: a.animal, role: rulesRole(a.role, a.esa),
  };
  if (a.leg_choice === "one_way" && !a.round_trip && !a.return_date) t.leg_choice = "one_way"; // the buyer's own answer; never assumed
  if (a.round_trip && a.return_date) { t.return_date = a.return_date; t.return_flight_number = a.return_flight_number || null; }
  if (a.role === "Service animal" && a.psd) t.service_kind = "psd";
  if (a.connecting === true) t.connecting = true;
  if (a.connecting === true && a.second_airline && a.second_airline !== a.airline) t.second_airline = a.second_airline;
  if (["cabin", "hold", "unsure"].includes(a.pet_travel)) t.pet_travel = a.pet_travel;
  if (a.pet_count === 2 && a.role !== "Service animal") t.pet_count = 2;
  for (const k of TRIP_TEXT) if (t[k] != null) { if (typeof t[k] !== "string") return null; t[k] = t[k].slice(0, 200); }
  if (!t.origin || !t.destination || !t.airline || !DATE.test(String(t.travel_date || ""))) return null;
  if (t.return_date && !DATE.test(String(t.return_date))) delete t.return_date;
  const segments = segmentsToStore(a);
  if (segments && JSON.stringify(segments).length < 4000) t.segments = segments;
  for (const k of ["flight_snapshot", "return_flight_snapshot"]) {
    const v = k === "flight_snapshot" ? a.flight_snapshot : a.return_flight_snapshot;
    if (v && typeof v === "object" && JSON.stringify(v).length < 8000 && (k === "flight_snapshot" || t.return_date)) t[k] = v;
  }
  return t;
}

