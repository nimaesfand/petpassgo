// Where a rule applies and what it answers, as facts a person has reviewed. The words shown to a customer never decide it.
// A rule can carry: outcome ("required" | "not_required" | "unknown"), areas (where the flight lands), except_areas, from_areas, except_from_areas (where it starts),
// mode ("cabin" | "hold"). Anything missing or contradictory is "unknown", and an unknown answer holds the trip: no sale and no unlock.
//
// Two questions are kept apart:
//   1. airlinePapers   does the AIRLINE ask for health papers on this flight?
//   2. entryRules      do we have the rules of the PLACE the pet flies to?
// "The airline doesn't ask" never means "no papers needed".
// Pure: no network, no database.
import { areaOf, placeOf, MAINLAND } from "./ruleAreas.js";

export const OUTCOMES = ["required", "not_required", "unknown"];

// The live rule table has no columns for these yet. Until it does, the rules below are labelled here, one by one, from their own source.
// A label belongs to the exact text and source page that were reviewed (seen). If the title, the words, the page, the status or the places
// change in any way, the label is gone and the trip is held until someone looks again. A newer "last checked" date alone changes nothing.
// Only rules for the places we sell are listed; every other health rule is "unknown".
const L = (airline, trip_type, animal_type, role, category, title, label, seen) => ({ airline, trip_type, animal_type, role, category, title, label, seen });
export function contentPrint(r) {
  const s = [r?.title, r?.description, r?.source_url, r?.status, r?.destination_match].map((v) => String(v || "").trim()).join("\n");
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b + c, 0x85ebca6b) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
const H = "HEALTH DOCUMENTATION";
export const LABELS = [
  L("United", "domestic", "Any", "Pet", H, "Health certificate encouraged, not required on domestic United trips", { outcome: "not_required", areas: [MAINLAND], mode: "cabin" }, "22085bac18f22137"),
  L("Alaska Airlines", "domestic", "Any", "Pet", "HEALTH CERTIFICATE", "Health certificate needed for mainland-Hawaii trips, not interisland", { outcome: "required", areas: ["US-HI"], from_areas: [MAINLAND, "US-AK"] }, "b230eda5791d0236"),
  L("Hawaiian Airlines", "domestic", "Any", "Pet", "HEALTH CERTIFICATE", "Health certificate needed for mainland-Hawaii trips, not interisland", { outcome: "required", areas: ["US-HI"], from_areas: [MAINLAND, "US-AK"] }, "897ace969b4ad6d9"),
  L("Aeroméxico", "international", "Any", "Pet", H, "Health certificate and vaccination record required for cabin pets", { outcome: "required", areas: ["MX"], mode: "cabin" }, "6143b7139eb5444d"),
  L("Viva Aerobus", "international", "Any", "Pet", H, "Flights within Mexico: vet health certificate within 5 days, rabies vaccine within a year", { outcome: "required", areas: ["MX"], from_areas: ["MX"] }, "03b3e66b220e8d97"),
  L("Any", "international", "Dog", "Pet", H, "Canada: dogs 8 months and older need only a rabies vaccination certificate", { outcome: "required", areas: ["CA"] }, "f4da7666f15ab47c"),
  L("Any", "international", "Cat", "Pet", H, "Canada: cats 3 months and older need proof of a current rabies vaccination", { outcome: "required", areas: ["CA"] }, "a5af9febfbdcb758"),
  L("Any", "international", "Dog", "Pet", H, "Mexico: New World Screwworm inspection certificate required", { outcome: "required", areas: ["MX"] }, "74b6698a3878c480"),
  L("Any", "international", "Cat", "Pet", H, "Mexico: cats need no health certificate, only an inspection on arrival", { outcome: "not_required", areas: ["MX"] }, "5cdc45ff7f7be5c7"),
];
const SAME = ["airline", "trip_type", "animal_type", "role", "category", "title"];

// What the airline's own question is about. The entry rules of a place come from rows for "Any" airline.
const HEALTH = /HEALTH/;
export const isHealthRule = (r) => HEALTH.test(String(r?.category || "").toUpperCase());

// A list of places, each written the way we write them (US-48, US-NY, US-HI, CA). Anything else makes the whole list unusable.
const areaList = (v) => (Array.isArray(v) && v.length && v.every((x) => typeof x === "string" && /^[A-Z]{2}(-[A-Z0-9]{2})?$/.test(x)) ? v : null);
const given = (v) => v !== undefined && v !== null;
const NOTHING = { outcome: "unknown", areas: null, except: [], from: null, exceptFrom: [], mode: null, broken: true };
const noList = (v) => given(v) && !(Array.isArray(v) && !v.length) && !areaList(v);
// A place is known by its area and, in the 48 states, by its state: a rule may name either.
const namesOf = (p) => (p ? [p.area, ...(p.state ? [`US-${p.state}`] : [])] : []);

// -> { outcome, areas, except, from, mode }; outcome "unknown" and areas null when nobody has said
export function scopeOf(rule) {
  const r = rule || {}, own = [r.outcome, r.areas, r.except_areas, r.from_areas, r.except_from_areas, r.mode].some(given);
  const s = own ? r : LABELS.find((l) => SAME.every((k) => l[k] === r[k]) && l.seen === contentPrint(r))?.label || {};
  // One part that can't be read makes the whole answer unreadable. Ignoring just that part would make the rule reach further than it says.
  const bad = (given(s.outcome) && !OUTCOMES.includes(s.outcome)) || (given(s.areas) && !areaList(s.areas)) || (given(s.from_areas) && !areaList(s.from_areas))
    || noList(s.except_areas) || noList(s.except_from_areas) || (given(s.mode) && s.mode !== "cabin" && s.mode !== "hold");
  if (bad) return NOTHING;
  return { outcome: s.outcome || "unknown", areas: areaList(s.areas), except: areaList(s.except_areas) || [], from: areaList(s.from_areas), exceptFrom: areaList(s.except_from_areas) || [], mode: s.mode || null, broken: false };
}
export const outcomeOf = (rule) => scopeOf(rule).outcome;

// May this rule be SHOWN for a flight? Only a labelled place can rule it out. An unlabelled rule is still shown where its own place
// words match, as before; it just can't answer a question (reaches).
export function shownFor(rule, origin, destination) {
  const s = scopeOf(rule);
  if (s.broken || (!s.areas && !s.except.length && !s.from && !s.exceptFrom.length)) return true;
  return reaches(rule, { origin, destination });
}

// Does a labelled rule reach this flight? A place we can't name is never reached, and neither is one the rule doesn't list.
export function reaches(rule, leg) {
  const s = scopeOf(rule), to = namesOf(placeOf(leg?.destination)), from = namesOf(placeOf(leg?.origin)), has = (list, names) => names.some((n) => list.includes(n));
  if (!to.length || !from.length || !s.areas || !has(s.areas, to) || has(s.except, to)) return false;
  return !has(s.exceptFrom, from) && (!s.from || has(s.from, from));
}

const forPet = (rule, trip) => (!rule.animal_type || rule.animal_type === "Any" || rule.animal_type === (trip?.animal_type || trip?.animal)) && (!rule.role || rule.role === "Any" || rule.role === (trip?.role || "Pet"));
function settle(rows, leg, trip) {
  const said = new Set(rows.filter((r) => reaches(r, leg) && forPet(r, trip) && (!scopeOf(r).mode || scopeOf(r).mode === leg?.mode)).map(outcomeOf));
  return said.size === 1 ? [...said][0] : "unknown"; // none, or two that disagree
}

// 1. rows: this airline's sourced rules that already match the flight. -> "required" | "not_required" | "unknown"
export const airlinePapers = (rows, leg, trip) => settle((rows || []).filter((r) => isHealthRule(r) && r.airline !== "Any"), leg, trip);

// 2. The place. Every destination needs its own reviewed entry rule for this pet: for a mainland flight, the rule of the STATE it lands in.
// Until somebody has reviewed it, the answer is "unknown" and the trip is held (ChatGPT for the founder, January 1, 2027): "your state may
// have its own rule" is not an answer we can sell on.
// An entry rule is a row for "Any" airline whose areas name the place itself: "US-NY". "US-48" says nothing here, because no rule is the same
// in all 48 states. Hawaii, Alaska, the territories, Canada and Mexico stay held even with rows, until their conditions and every step an
// owner has to take have been checked.
const HELD_PLACES = new Set(["CA", "MX", "US-HI", "US-AK", "US-PR", "US-VI", "US-GU", "US-MP", "US-AS"]);

// -> { state: "known" | "unknown", outcome, place }; place = what to name when we don't know: a state's two letters, or the area
export function entryRules(rows, leg, trip) {
  const to = placeOf(leg?.destination), from = areaOf(leg?.origin), place = to?.area === MAINLAND ? to.state : to?.area || null;
  const no = { state: "unknown", outcome: "unknown", place };
  if (!to || !from || !/^US-/.test(from) || HELD_PLACES.has(to.area) || to.area !== MAINLAND) return no; // starting outside the U.S. hasn't been reviewed either
  const here = `US-${to.state}`;
  const mine = (rows || []).filter((r) => isHealthRule(r) && r.airline === "Any" && forPet(r, trip) && scopeOf(r).areas?.includes(here) && reaches(r, leg) && (!scopeOf(r).mode || scopeOf(r).mode === leg?.mode));
  const said = new Set(mine.map(outcomeOf));
  return said.size === 1 && !said.has("unknown") ? { state: "known", outcome: [...said][0], place } : no;
}
