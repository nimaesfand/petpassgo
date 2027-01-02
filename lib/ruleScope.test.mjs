// Where a rule applies and what it answers. Synthetic rules, except the labels, which name real rules by title. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { AIRPORTS, selectableAirports } from "./airports.js";
import { placeOf, areaOf } from "./ruleAreas.js";
import { contentPrint, LABELS, airlinePapers, entryRules, outcomeOf, reaches, scopeOf, shownFor } from "./ruleScope.js";
import { saleDecision } from "./saleGuard.js";
import { buildPassCards, isFactCard } from "./passCards.js";
import { isEasyTrip, planFromRows } from "./easyTrip.js";

const at = (c) => `${c} (${c})`, LAX = at("LAX"), JFK = at("JFK"), HNL = at("HNL"), OGG = at("OGG"), ANC = at("ANC"), SJU = at("SJU"), YYZ = at("YYZ"), CUN = at("CUN"), LHR = at("LHR");
const row = (category, o = {}) => ({ id: category + (o.airline || "") + (o.title || ""), airline: "United", animal_type: "Any", role: "Pet", trip_type: "domestic", category, title: category, description: "", destination_match: null, status: "attention", source_url: "https://example.test/r", verified_at: "2026-12-01", ...o });
// A made-up rule that carries the same facts as one of the labels, in its own columns.
const named = (airline, start, o = {}) => { const l = LABELS.find((x) => x.airline === airline && x.title.startsWith(start)); return row(l.category, { airline, trip_type: l.trip_type, animal_type: l.animal_type, role: l.role, title: l.title, ...l.label, ...o }); };
// A reviewed rule of the place a flight lands in. Made up: no state's real rule has been reviewed yet.
const place = (area, o = {}) => row("HEALTH DOCUMENTATION", { airline: "Any", role: "Any", title: `Entry ${area}`, outcome: "not_required", areas: [area], ...o }), NY = place("US-NY"), CA_ = place("US-CA");
const UNITED = named("United", "Health certificate encouraged");
const air3 = (airline = "United", trip_type = "domestic") => ["PET FEE", "BOOKING REQUIREMENT", "KENNEL REQUIREMENT"].map((c) => row(c, { airline, trip_type })), base = (...x) => [...air3(...x), NY, CA_];
const trip = (o = {}) => ({ role: "Pet", animal_type: "Dog", airline: "United", origin: LAX, destination: JFK, travel_date: "2027-03-01", trip_shape: "one_way", pet_travel: "cabin", connecting: false, ...o });
const sale = (t, rows) => { const d = saleDecision({ trip: t, rows, today: "2027-01-01" }); return d.ok ? "ok" : d.coverage && d.reason !== "return_hold" ? d.coverage.flatMap((c) => c.missing).join() : d.reason; };
const easy = (t, rows) => isEasyTrip(t, planFromRows(rows, t));

test("every U.S. airport we offer has its state or territory; anything else is 'we can't say'", () => {
  for (const a of selectableAirports()) assert.ok(areaOf(at(a.code)), `${a.code} has no place`);
  for (const a of AIRPORTS.filter((x) => x.country === "US")) assert.ok(placeOf(at(a.code)).state, a.code);
  assert.deepEqual(["ATL", "DCA", "MFR", "HNL", "ANC", "SJU", "YYZ", "CUN", "LHR"].map((c) => areaOf(at(c))), ["US-48", "US-48", "US-48", "US-HI", "US-AK", "US-PR", "CA", "MX", "GB"]);
  assert.equal(placeOf(at("ATL")).state, "GA"); assert.equal(placeOf(at("MFR")).state, "OR"); assert.equal(placeOf(at("CVG")).state, "KY");
  for (const x of ["St. Thomas, VI (STT)", "Springfield", "", null, "(ZZZ)", "New York, United States"]) assert.equal(areaOf(x), null, String(x));
});
test("'not required' for the 48 states answers only there: not Hawaii, Alaska, Puerto Rico, the Virgin Islands, abroad or an unknown place", () => {
  const rows = [...base(), UNITED];
  assert.equal(sale(trip(), rows), "ok"); assert.equal(easy(trip(), rows), true);
  for (const to of [HNL, ANC, SJU]) { assert.equal(sale(trip({ destination: to }), rows), "health,entry", to); assert.equal(easy(trip({ destination: to }), rows), false, to); }
  assert.equal(sale(trip({ destination: "St. Thomas, VI (STT)" }), rows), "route"); assert.equal(sale(trip({ destination: LHR }), rows), "route"); assert.equal(sale(trip({ destination: "Somewhere" }), rows), "route");
  for (const from of [HNL, ANC, SJU]) assert.equal(sale(trip({ origin: from }), rows), "ok", `${from} to the 48 states`);
});
test("a rule with no reviewed place or outcome answers nothing, however it is worded", () => {
  for (const words of ["Health certificate not required", "Health certificate encouraged, not required", "Health certificate required", "No health papers needed anywhere in the U.S."]) {
    const r = row("HEALTH DOCUMENTATION", { title: words, description: words }); assert.equal(outcomeOf(r), "unknown");
    assert.equal(sale(trip(), [...base(), r]), "health"); assert.equal(easy(trip(), [...base(), r]), false);
  }
});
test("wording never decides the price: the same reviewed answer in any words gives the same result", () => {
  const say = (title, outcome) => row("HEALTH DOCUMENTATION", { title, description: title, outcome, areas: ["US-48"] });
  for (const words of ["Not required", "Doesn't require one", "Nothing to bring", "Health certificate REQUIRED"]) { assert.equal(easy(trip(), [...base(), say(words, "not_required")]), true, words); assert.equal(easy(trip(), [...base(), say(words, "required")]), false, words); assert.equal(sale(trip(), [...base(), say(words, "required")]), "ok"); }
  assert.equal(isFactCard(row("GENERAL NOTE", { description: "A letter is not required" })), false);
});
test("exclusions, disagreement and broken labels", () => {
  const r = (o) => row("HEALTH DOCUMENTATION", { outcome: "not_required", areas: ["US-48", "US-PR"], except_areas: ["US-PR"], ...o }), leg = (to, o = {}) => ({ origin: LAX, destination: to, mode: "cabin", ...o });
  assert.equal(reaches(r(), leg(JFK)), true); assert.equal(reaches(r(), leg(SJU)), false); assert.equal(reaches(r({ areas: null }), leg(JFK)), false); assert.equal(reaches(r({ areas: [] }), leg(JFK)), false);
  const papers = (...rs) => airlinePapers(rs, leg(JFK), trip());
  assert.equal(papers(r()), "not_required"); assert.equal(papers(r(), r({ outcome: "required" })), "unknown"); assert.equal(papers(r(), r({ outcome: "unknown" })), "unknown"); assert.equal(papers(r({ outcome: "probably not" })), "unknown"); assert.equal(papers(), "unknown");
});
test("species, and cabin or hold", () => {
  const cats = row("HEALTH DOCUMENTATION", { animal_type: "Cat", outcome: "not_required", areas: ["US-48"] });
  assert.equal(sale(trip(), [...base(), cats]), "health"); assert.equal(sale(trip({ animal_type: "Cat" }), [...base(), cats]), "ok");
  const hold = [...base(), row("CARGO"), UNITED]; assert.equal(sale(trip({ pet_travel: "hold" }), hold), "health"); // the answer is about cabin pets
  for (const x of ["unsure", "", null]) assert.equal(sale(trip({ pet_travel: x }), [...base(), UNITED]), "travel_mode");
  for (const blocks of ["all", "cabin"]) assert.equal(sale(trip(), [...base(), UNITED, row("PET POLICY", { blocks })]), "blocked"); assert.equal(sale(trip(), [...base(), UNITED, row("PET POLICY", { blocks: "hold" })]), "ok");
});
test("a label belongs to the exact words and page that were reviewed: any change takes it away, a newer check date doesn't", () => {
  const l = LABELS[0], real = { airline: l.airline, trip_type: l.trip_type, animal_type: l.animal_type, role: l.role, category: l.category, title: l.title, status: "complete", destination_match: null, source_url: "https://www.united.com/en/us/fly/travel/traveling-with-pets.html", verified_at: "2026-11-08",
    description: "For travel within the U.S., United encourages a certificate of health from your vet (your name and phone, the pet's description, and recent vaccines). It is not required for domestic cabin pets. International flights, including Canada and Mexico, do require a health and vaccination certificate. Good to know \u2014 not a task to mark done." };
  assert.equal(contentPrint(real), l.seen); assert.equal(outcomeOf(real), "not_required"); assert.equal(outcomeOf({ ...real, verified_at: "2027-06-01" }), "not_required");
  for (const o of [{ title: `${real.title}.` }, { description: real.description.replace("not required", "required") }, { description: "" }, { source_url: "https://www.united.com/en/us/fly/travel/pets.html" }, { status: "attention" }, { destination_match: "hawaii" }, { airline: "Delta" }]) assert.equal(outcomeOf({ ...real, ...o }), "unknown", JSON.stringify(Object.keys(o)));
  for (const x of LABELS) assert.match(x.seen, /^[0-9a-f]{16}$/);
});
test("a place, mode or answer that can't be read makes the whole rule answer nothing; it never reaches further", () => {
  const leg = { origin: LAX, destination: JFK, mode: "cabin" }, ok = { outcome: "not_required", areas: ["US-48"] }, says = (o) => airlinePapers([row("HEALTH DOCUMENTATION", { ...ok, ...o })], leg, trip());
  assert.equal(says({}), "not_required");
  for (const o of [{ areas: "US-48" }, { areas: ["US-48", ""] }, { areas: ["US-48", 7] }, { areas: ["us-48"] }, { areas: ["US-48 "] }, { areas: {} }, { except_areas: "US-NY" }, { except_areas: [null] }, { except_areas: ["New York"] }, { from_areas: [] }, { from_areas: "US-48" }, { from_areas: ["US-48", "x"] }, { mode: "Cabin" }, { mode: "" }, { mode: "cargo" }, { outcome: "no" }, { outcome: "" }, { outcome: true }, { outcome: null }]) assert.equal(says(o), "unknown", JSON.stringify(o));
  for (const o of [{ except_from_areas: "US-TX" }, { except_from_areas: [1] }, { except_from_areas: ["Texas"] }]) assert.equal(says(o), "unknown", JSON.stringify(o));
  assert.equal(says({ except_areas: [], except_from_areas: [] }), "not_required");
});
test("the destination's own rule: unknown holds the trip, and never looks like a yes", () => {
  const air = [...air3(), UNITED]; assert.equal(sale(trip(), air), "entry"); assert.equal(easy(trip(), air), false); assert.deepEqual(entryRules(air, { origin: LAX, destination: JFK }, trip()), { state: "unknown", outcome: "unknown", place: "NY" });
  assert.equal(saleDecision({ trip: trip(), rows: air, today: "2027-01-01" }).reason, "entry");
  assert.equal(sale(trip(), [...air, NY]), "ok"); assert.equal(easy(trip(), [...air, NY]), true); assert.equal(sale(trip(), [...air, CA_]), "entry", "California's rule says nothing about New York");
  for (const o of [{ areas: ["US-48"] }, { areas: ["US"] }, { outcome: "unknown" }, { outcome: null }, { airline: "United" }, { animal_type: "Cat" }, { source_url: "" }, { verified_at: null }, { from_areas: ["US-HI"] }, { mode: "hold" }, { except_areas: ["US-NY"] }, { category: "GENERAL NOTE" }]) assert.equal(sale(trip(), [...air, place("US-NY", o)]), "entry", JSON.stringify(o));
  // Where the trip starts can change the answer: a state with a screwworm zone is left out, by its own name.
  const DFW = at("DFW"), zone = [...air, place("US-NY", { except_from_areas: ["US-TX", "US-NM", "US-AZ"] })]; assert.equal(sale(trip(), zone), "ok"); assert.equal(sale(trip({ origin: DFW }), zone), "entry"); assert.equal(easy(trip({ origin: DFW }), zone), false);
  assert.equal(sale(trip(), [...air, place("US-NY", { from_areas: ["US-CA"] })]), "ok"); assert.equal(sale(trip({ origin: DFW }), [...air, place("US-NY", { from_areas: ["US-CA"] })]), "entry");
  assert.equal(sale(trip(), [...air, NY, place("US-NY", { title: "Another", outcome: "required" })]), "entry", "two that disagree");
  const needs = [...air, place("US-NY", { outcome: "required" })]; assert.equal(sale(trip(), needs), "ok"); assert.equal(easy(trip(), needs), false, "papers to bring: not a simple trip");
  assert.equal(sale(trip({ role: "Service animal" }), [row("REQUIRED FORM", { airline: "Any", role: "Service animal" }), row("SUBMISSION", { role: "Service animal" })]), "entry", "a service dog's trip is held as well");
});
test("Canada, Mexico and the places outside the 48 states stay held, whatever rows exist", () => {
  const aero = [...air3("Aeroméxico", "international"), row("HEALTH DOCUMENTATION", { airline: "Aeroméxico", trip_type: "international", outcome: "required", areas: ["MX", "CA"] })], to = (d, o = {}) => trip({ airline: "Aeroméxico", destination: d, ...o });
  for (const [d, a, l] of [[CUN, "MX", named("Any", "Mexico: New World")], [YYZ, "CA", named("Any", "Canada: dogs")]]) assert.equal(sale(to(d), [...aero, l, place(a, { trip_type: "international" })]), "entry", d);
  assert.equal(sale(to(LAX, { origin: CUN }), [...aero, CA_]), "health,entry", "coming into the U.S. isn't reviewed");
  for (const [d, a] of [[HNL, "US-HI"], [ANC, "US-AK"], [SJU, "US-PR"]]) assert.equal(entryRules([place(a)], { origin: LAX, destination: d }, trip()).state, "unknown", a);
});
test("Hawaii stays held with today's rules, and a flight between islands isn't covered by the mainland rule", () => {
  const ak = named("Alaska Airlines", "Health certificate needed"), rows = [...base("Alaska Airlines"), { ...ak, destination_match: "hawaii,honolulu,hnl,ogg" }];
  assert.equal(sale(trip({ airline: "Alaska Airlines", destination: HNL }), rows), "entry"); assert.equal(sale(trip({ airline: "Alaska Airlines", origin: OGG, destination: HNL }), rows), "health,entry");
});
test("the pass shows a labelled rule only where it applies; an unlabelled one is still shown, without answering anything", () => {
  const cards = (to) => buildPassCards([...base(), UNITED], trip({ destination: to })).filter((c) => /HEALTH/.test(c.category || "") && /encourag/i.test(`${c.title} ${c.shortTitle} ${c.what} ${c.description}`)).length;
  assert.ok(cards(JFK) > 0); assert.equal(cards(SJU), 0); assert.equal(cards(HNL), 0);
  assert.equal(shownFor(row("HEALTH DOCUMENTATION"), LAX, SJU), true); assert.equal(scopeOf(null).outcome, "unknown");
});
