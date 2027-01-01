// Where a rule applies and what it answers, as facts a person has reviewed. The words shown to a customer never decide it.
// A rule can carry: outcome ("required" | "not_required" | "unknown"), areas (where the flight lands), except_areas, from_areas, mode
// ("cabin" | "hold"). Anything missing or contradictory is "unknown", and an unknown answer holds the trip: no sale and no unlock.
//
// Two questions are kept apart:
//   1. airlinePapers   does the AIRLINE ask for health papers on this flight?
//   2. entryRules      do we have the rules of the PLACE the pet flies to?
// "The airline doesn't ask" never means "no papers needed".
// Pure: no network, no database.
import { areaOf, MAINLAND } from "./ruleAreas.js";

export const OUTCOMES = ["required", "not_required", "unknown"];

// The live rule table has no columns for these yet. Until it does, the rules below are labelled here, one by one, from their own source.
// A rule is recognised by who it is for and its exact title, so an edited rule loses its label and the trip is held until someone
// looks again. Only rules for the places we sell are listed; every other health rule is "unknown".
const L = (airline, trip_type, animal_type, role, category, title, label) => ({ airline, trip_type, animal_type, role, category, title, label });
const H = "HEALTH DOCUMENTATION";
export const LABELS = [
  L("United", "domestic", "Any", "Pet", H, "Health certificate encouraged, not required on domestic United trips", { outcome: "not_required", areas: [MAINLAND], mode: "cabin" }),
  L("Alaska Airlines", "domestic", "Any", "Pet", "HEALTH CERTIFICATE", "Health certificate needed for mainland-Hawaii trips, not interisland", { outcome: "required", areas: ["US-HI"], from_areas: [MAINLAND, "US-AK"] }),
  L("Hawaiian Airlines", "domestic", "Any", "Pet", "HEALTH CERTIFICATE", "Health certificate needed for mainland-Hawaii trips, not interisland", { outcome: "required", areas: ["US-HI"], from_areas: [MAINLAND, "US-AK"] }),
  L("Aeroméxico", "international", "Any", "Pet", H, "Health certificate and vaccination record required for cabin pets", { outcome: "required", areas: ["MX"], mode: "cabin" }),
  L("Viva Aerobus", "international", "Any", "Pet", H, "Flights within Mexico: vet health certificate within 5 days, rabies vaccine within a year", { outcome: "required", areas: ["MX"], from_areas: ["MX"] }),
  L("Any", "international", "Dog", "Pet", H, "Canada: dogs 8 months and older need only a rabies vaccination certificate", { outcome: "required", areas: ["CA"] }),
  L("Any", "international", "Cat", "Pet", H, "Canada: cats 3 months and older need proof of a current rabies vaccination", { outcome: "required", areas: ["CA"] }),
  L("Any", "international", "Dog", "Pet", H, "Mexico: New World Screwworm inspection certificate required", { outcome: "required", areas: ["MX"] }),
  L("Any", "international", "Cat", "Pet", H, "Mexico: cats need no health certificate, only an inspection on arrival", { outcome: "not_required", areas: ["MX"] }),
];
const SAME = ["airline", "trip_type", "animal_type", "role", "category", "title"];

// What the airline's own question is about. The entry rules of a place come from rows for "Any" airline.
const HEALTH = /HEALTH/;
export const isHealthRule = (r) => HEALTH.test(String(r?.category || "").toUpperCase());

const areaList = (v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === "string" && x.trim()) ? v : null);

// -> { outcome, areas, except, from, mode }; outcome "unknown" and areas null when nobody has said
export function scopeOf(rule) {
  const r = rule || {}, own = r.outcome != null || r.areas != null || r.except_areas != null || r.from_areas != null || r.mode != null;
  const s = own ? r : LABELS.find((l) => SAME.every((k) => l[k] === r[k]))?.label || {};
  return { outcome: OUTCOMES.includes(s.outcome) ? s.outcome : "unknown", areas: areaList(s.areas), except: areaList(s.except_areas) || [], from: areaList(s.from_areas), mode: s.mode === "cabin" || s.mode === "hold" ? s.mode : null };
}
export const outcomeOf = (rule) => scopeOf(rule).outcome;

// May this rule be SHOWN for a flight? Only a labelled place can rule it out. An unlabelled rule is still shown where its own place
// words match, as before; it just can't answer a question (reaches).
export function shownFor(rule, origin, destination) {
  const s = scopeOf(rule);
  if (!s.areas && !s.except.length && !s.from) return true;
  return reaches(rule, { origin, destination });
}

// Does a labelled rule reach this flight? A place we can't name is never reached, and neither is one the rule doesn't list.
export function reaches(rule, leg) {
  const s = scopeOf(rule), to = areaOf(leg?.destination), from = areaOf(leg?.origin);
  if (!to || !from || !s.areas || !s.areas.includes(to) || s.except.includes(to)) return false;
  if (s.from && !s.from.includes(from)) return false;
  return true;
}

const forPet = (rule, trip) => (!rule.animal_type || rule.animal_type === "Any" || rule.animal_type === (trip?.animal_type || trip?.animal)) && (!rule.role || rule.role === "Any" || rule.role === (trip?.role || "Pet"));
function settle(rows, leg, trip) {
  const said = new Set(rows.filter((r) => reaches(r, leg) && forPet(r, trip) && (!scopeOf(r).mode || scopeOf(r).mode === leg?.mode)).map(outcomeOf));
  return said.size === 1 ? [...said][0] : "unknown"; // none, or two that disagree
}

// 1. rows: this airline's sourced rules that already match the flight. -> "required" | "not_required" | "unknown"
export const airlinePapers = (rows, leg, trip) => settle((rows || []).filter((r) => isHealthRule(r) && r.airline !== "Any"), leg, trip);

// 2. The place. Written out one by one; a place that isn't here is held.
//   state  each state sets its own rule (USDA). We say so and don't claim to know it.
//   rows   we have reviewed entry rules, and this pet needs one that fits it
//   hold   we know something is missing
const PLACES = { [MAINLAND]: "state", CA: "rows", MX: "rows", "US-HI": "hold", "US-AK": "hold", "US-PR": "hold", "US-VI": "hold" };
export const STATE_NOTE = "Your destination state may have its own rule for pets, so check it with your vet or USDA.";

// -> { state: "check_state" | "known" | "unknown", outcome }
export function entryRules(rows, leg, trip) {
  const to = areaOf(leg?.destination), from = areaOf(leg?.origin), kind = PLACES[to], inUS = !!from && /^US-/.test(from);
  const no = { state: "unknown", outcome: "unknown" };
  if (!kind || !inUS) return no; // a flight that starts outside the U.S. has entry rules we haven't reviewed
  if (kind === "state") return { state: "check_state", outcome: "unknown" };
  if (kind === "hold") return no;
  const outcome = settle((rows || []).filter((r) => isHealthRule(r) && r.airline === "Any"), leg, trip);
  return outcome === "unknown" ? no : { state: "known", outcome };
}
