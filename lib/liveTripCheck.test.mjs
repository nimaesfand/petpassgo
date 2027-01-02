// Which trips the live site may sell or open. The server's answer, from the saved trip and the rules it loaded itself.
import test from "node:test";
import assert from "node:assert/strict";
import { checkedTrip, liveTripHold } from "./liveTripCheck.js";
import { checkoutKeyFromAnswers } from "./checkoutKey.js";

const LAX = "Los Angeles, CA (LAX)", JFK = "New York, NY (JFK)", HNL = "Honolulu, HI (HNL)", YVR = "Vancouver, BC (YVR)";
const answers = (o = {}) => ({ leg_choice: "one_way", origin: LAX, destination: JFK, airline: "United", date: "2030-02-12", animal: "Dog", role: "Pet", round_trip: false, connecting: false, flight_number: "", ...o });
const saved = (a, o = {}) => ({ id: "t", origin: a.origin, destination: a.destination, airline: a.airline, travel_date: a.date, animal_type: a.animal, role: a.role, flight_number: a.flight_number || null, pet_travel: "cabin", checkout_key: checkoutKeyFromAnswers(a), ...o });
const rule = (category, o = {}) => ({ airline: "United", animal_type: "Any", role: "Pet", trip_type: "domestic", category, title: category, destination_match: null, source_url: "https://x.test/p", verified_at: "2026-12-30", ...(category === "HEALTH" ? { outcome: "required", areas: ["US-48"] } : {}), ...o });
const NY = rule("HEALTH", { airline: "Any", role: "Any", outcome: "not_required", areas: ["US-NY"] }); // a reviewed rule of the place itself. Made up.
const ALL = [...["PET FEE", "BOOKING", "CARRIER", "HEALTH"].map((c) => rule(c)), NY];
const db = (rows) => ({ from: () => ({ select: () => ({ in: () => ({ in: () => ({ in: async () => (rows ? { data: rows, error: null } : { data: null, error: { message: "down" } }) }) }) }) }) });
const why = async (trip, rows = ALL) => (await liveTripHold(db(rows), trip, trip.checkout_key))?.reason || "ok";

test("one direct flight with sourced rules for every subject is fine", async () => assert.equal(await why(saved(answers())), "ok"));
test("each missing subject, an undated rule, an unsourced rule or unreadable rules hold it", async () => {
  for (let i = 0; i < 4; i++) assert.equal(await why(saved(answers()), ALL.filter((_, n) => n !== i)), "not_covered");
  assert.equal(await why(saved(answers()), ALL.slice(0, 4)), "entry", "only the destination's own rule is missing");
  assert.equal(await why(saved(answers()), [...ALL.slice(0, 3), NY, rule("HEALTH", { verified_at: null })]), "not_covered"); assert.equal(await why(saved(answers()), [...ALL.slice(0, 3), NY, rule("HEALTH", { source_url: "" })]), "not_covered"); assert.equal(await why(saved(answers()), null), "rules_unavailable");
});
test("round trips and connections are held however they were saved", async () => {
  assert.equal(await why(saved(answers({ round_trip: true, return_date: "2030-02-20" }), { return_date: "2030-02-20" })), "return_hold");
  for (const o of [{ connecting: true }, { second_airline: "Delta" }, { segments: [{}, {}] }]) assert.equal(await why(saved(answers(), o)), "connection");
});
test("a part the database left out is noticed: a lost return date, a lost stop, a changed airport, or no fingerprint at all", () => {
  assert.equal(checkedTrip(saved(answers({ round_trip: true, return_date: "2030-02-20" })), checkoutKeyFromAnswers(answers({ round_trip: true, return_date: "2030-02-20" }))).held.reason, "details");
  const c = answers({ connecting: true, stop: "Denver, CO (DEN)" }); assert.equal(checkedTrip(saved(c), checkoutKeyFromAnswers(c)).held.reason, "details");
  assert.equal(checkedTrip(saved(answers(), { destination: HNL }), checkoutKeyFromAnswers(answers())).held.reason, "details"); assert.equal(checkedTrip(saved(answers()), null).held.reason, "details");
});
test("past dates, Hawaii, and a service dog outside the mainland are held; a mainland service dog is never charged for a pass", async () => {
  assert.equal(await why(saved(answers({ date: "2020-02-12" }))), "past"); assert.equal(await why(saved(answers({ destination: HNL }))), "entry");
  assert.equal(await why(saved(answers({ destination: YVR, role: "Service animal" }))), "entry"); const dog = [NY, rule("SUBMISSION", { role: "Service animal" }), rule("REQUIRED FORM", { airline: "Any", role: "Service animal" })];
  assert.equal(await why(saved(answers({ role: "Service animal" })), dog), "included"); assert.equal(await why(saved(answers({ role: "Service animal" })), dog.slice(1)), "entry", "a service dog's trip is held too when the state's rule isn't known"); assert.equal(await why(saved(answers({ role: "Service animal" }))), "not_covered", "held plainly when its own rules are missing"); assert.equal(await why(saved(answers({ role: "Service animal" })), dog.map((r) => ({ ...r, blocks: null }))), "included"); assert.equal(await why(saved(answers({ role: "Service animal" })), [...dog, rule("SERVICE ANIMAL POLICY", { role: "Service animal", blocks: "cabin" })]), "blocked");
});
test("a flight flown by another airline needs that airline's rules too", async () => assert.equal(await why(saved(answers(), { flight_snapshot: { airline: "United", airline_iata: "UA", codeshare: { airline_name: "SkyWest", airline_iata: "OO" } } })), "not_covered"));
test("nobody said one way or round trip: held, whatever else is right", async () => {
  for (const leg_choice of [undefined, null, "", "return"]) { const a = answers({ leg_choice }); assert.equal(await why(saved(a, { checkout_key: checkoutKeyFromAnswers({ ...a, round_trip: false }) })), "shape", String(leg_choice)); }
});
