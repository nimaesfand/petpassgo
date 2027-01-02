// Where a rule applies and what it answers. Synthetic rules, except the labels, which name real rules by title. Pure.
import test from "node:test";
import assert from "node:assert/strict";
import { AIRPORTS, selectableAirports } from "./airports.js";
import { placeOf, areaOf } from "./ruleAreas.js";
import { LABELS, airlinePapers, entryRules, outcomeOf, reaches, scopeOf, shownFor } from "./ruleScope.js";
import { saleDecision } from "./saleGuard.js";
import { buildPassCards, isFactCard } from "./passCards.js";
import { isEasyTrip, planFromRows } from "./easyTrip.js";

const at = (c) => `${c} (${c})`, LAX = at("LAX"), JFK = at("JFK"), HNL = at("HNL"), OGG = at("OGG"), ANC = at("ANC"), SJU = at("SJU"), YYZ = at("YYZ"), CUN = at("CUN"), LHR = at("LHR");
const row = (category, o = {}) => ({ id: category + (o.airline || "") + (o.title || ""), airline: "United", animal_type: "Any", role: "Pet", trip_type: "domestic", category, title: category, description: "", destination_match: null, status: "attention", source_url: "https://example.test/r", verified_at: "2026-12-01", ...o });
const named = (airline, start, o = {}) => { const l = LABELS.find((x) => x.airline === airline && x.title.startsWith(start)); return row(l.category, { airline, trip_type: l.trip_type, animal_type: l.animal_type, role: l.role, title: l.title, ...o }); };
const UNITED = named("United", "Health certificate encouraged");
const base = (airline = "United", trip_type = "domestic") => ["PET FEE", "BOOKING REQUIREMENT", "KENNEL REQUIREMENT"].map((c) => row(c, { airline, trip_type }));
const trip = (o = {}) => ({ role: "Pet", animal_type: "Dog", airline: "United", origin: LAX, destination: JFK, travel_date: "2027-03-01", trip_shape: "one_way", pet_travel: "cabin", connecting: false, ...o });
const sale = (t, rows) => { const d = saleDecision({ trip: t, rows, today: "2027-01-01" }); return d.ok ? "ok" : d.coverage ? d.coverage.flatMap((c) => c.missing).join() : d.reason; };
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
  const edited = { ...UNITED, title: `${UNITED.title} (updated)` }; assert.equal(sale(trip(), [...base(), edited]), "health"); // an edited rule loses its label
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
test("the airline's papers and the place's entry rules are two questions", () => {
  const air = (o = {}) => row("HEALTH DOCUMENTATION", { airline: "Aeroméxico", trip_type: "international", outcome: "required", areas: ["MX", "CA"], ...o }), aero = [...base("Aeroméxico", "international"), air()], to = (d, o = {}) => trip({ airline: "Aeroméxico", destination: d, ...o });
  const dogMX = named("Any", "Mexico: New World"), catMX = named("Any", "Mexico: cats"), dogCA = named("Any", "Canada: dogs");
  assert.equal(sale(to(CUN), aero), "entry"); assert.equal(sale(to(CUN), [...aero, dogMX]), "ok"); assert.equal(sale(to(CUN), [...base("Aeroméxico", "international"), dogMX]), "health");
  assert.equal(sale(to(CUN), [...aero, catMX]), "entry", "a cat rule says nothing about a dog"); assert.equal(sale(to(CUN, { animal_type: "Cat" }), [...aero, catMX]), "ok"); assert.equal(sale(to(CUN), [...aero, dogCA]), "entry", "Canada's rule says nothing about Mexico");
  assert.equal(sale(to(LAX, { origin: CUN }), [...aero, air({ areas: ["US-48"] }), dogMX]), "entry", "coming into the U.S. isn't reviewed"); assert.equal(sale(to(YYZ, { origin: CUN }), [...aero, dogCA]), "entry");
  assert.deepEqual(entryRules([], { origin: LAX, destination: JFK }, trip()), { state: "check_state", outcome: "unknown" }, "we never claim to know a state's rule");
  assert.equal(sale(to(CUN, { role: "Service animal" }), [...aero, dogMX, row("REQUIRED FORM", { airline: "Any", role: "Service animal", trip_type: "international" }), row("SUBMISSION", { airline: "Aeroméxico", role: "Service animal", trip_type: "international" })]), "entry");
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
