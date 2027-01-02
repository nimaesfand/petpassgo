// The trip check: one reading of the airline fee for the comparison and the result, and one answer to "does Pet Vault cover this
// service-dog trip?". Pure. The fee titles marked "live" are the ones the public comparison returned on December 31, 2026.
import test from "node:test";
import assert from "node:assert/strict";
import { readFee, serviceDogFee, sortAirlines, orderNote, NO_FEE, CONFIRM_FEE } from "./petFee.js";
import { dotFormOnlyTrip } from "./serviceTrip.js";
import { tripFacts, tripVerdict } from "./verdict.js";

const LAX = "Los Angeles, CA (LAX)", JFK = "New York, NY (JFK)", HNL = "Honolulu, HI (HNL)", YVR = "Vancouver, BC (YVR)", ORD = "Chicago, IL (ORD)";
const dog = { origin: LAX, destination: JFK, airline: "United", animal: "Dog", role: "Service animal", esa: false, connecting: false };
const pet = { ...dog, role: "Pet", pet_travel: "cabin" };
const feeRow = (airline, title, over = {}) => ({ airline, animal_type: "Any", role: "Pet", trip_type: "domestic", category: "PET FEE", title, destination_match: null, status: "complete", ...over });

test("a known zero is no fee, in words or as $0", () => {
  for (const t of ["No charge", "No airline pet fee", "No pet fee", "$0", "$0.00", "$0 pet fee for a service dog", "Pet fee: $0"]) assert.deepEqual(readFee(t), { state: "none", label: NO_FEE, usd: 0 }, t);
});
test("a known amount keeps its amount (live titles)", () => {
  const seen = (t) => { const f = readFee(t); return [f.state, f.label, f.usd]; };
  assert.deepEqual(seen("$150 each way"), ["known", "$150 each way", 150]);
  assert.deepEqual(seen("$50 per segment"), ["known", "$50 per segment", 50]);
  assert.deepEqual(seen("$125 each way ($35 between Hawaiian Islands)"), ["known", "$125 each way", 125]);
  assert.deepEqual(seen("$75 each way if booked ahead ($100 walk-up)"), ["known", "$75 each way if booked ahead", 75]);
  assert.deepEqual(seen("International in-cabin pet fee: USD 200 each way"), ["known", "USD 200 each way", 200]);
  assert.deepEqual(seen("$1,050 each way"), ["known", "$1,050 each way", 1050]);
  assert.deepEqual(seen("$95 each way for a cat or small dog that fits under the seat"), ["known", "$95 each way", 95]); // long, still known
});
test("a range, a ceiling or another currency is shown but never ranked", () => {
  for (const t of ["Cabin pet fee: CA/US $50-$60 each way (Canada/U.S.), $100-$120 international", "Pet on board: up to $192 USD (low/high season per Volaris ancillaries PDF)", "$95-$150 each way", "from $95 each way", "CAD 60 each way", "$200 round trip"]) {
    const f = readFee(t); assert.equal(f.state, "known", t); assert.equal(f.usd, null, t); assert.match(f.label, /\d/, t);
  }
});
test("a range that starts at $0 is a range: never 'no fee', never ranked", () => {
  const seen = (t) => { const f = readFee(t); return [f.state, f.label, f.usd]; };
  for (const t of ["$0–$150 each way", "$0-$150", "$0 to $150", "$0 — $150", "$0 - $150 each way", "$0/$150", "$0 or $150", "$0 up to $150", "$0-150", "$0-150 USD", "US$0-US$150", "USD 0-150", "0-150 USD", "between $0 and $150", "$0.00 to $150.00", "No fee to $150"]) assert.deepEqual(seen(t), ["known", t, null], t);
  assert.deepEqual(seen("Cabin pet fee: $0–$150 each way"), ["known", "$0–$150 each way", null]);
  assert.deepEqual(seen("$0 to $150 each way depending on the route and the season"), ["known", "$0 to $150 each way", null]); // a long title keeps the whole range
  assert.deepEqual(seen("between $0 and $150 each way depending on the route"), ["known", "between $0 and $150 each way", null]);
});
test("zero with a second charge attached is not 'no fee' either", () => {
  for (const [t, label] of [["$0 (up to $150 on partner flights)", "$0 (up to $150 on partner flights)"], ["$0 for the first pet, $150 for the second", "$0 to $150"], ["$0 until March, then $50", "$0 until March, then $50"], ["No pet fee on some fares; $95 each way on others", "$0 to $95"]]) assert.deepEqual(readFee(t), { state: "known", label, usd: null }, t);
});
test("genuine zeros in other spellings, and two prices in one", () => {
  for (const t of ["$0 each way", "US$0", "USD 0 each way", "0 USD", "$0 pet fee, call 651-905-2737 to book", "No charge (service animals only)"]) assert.deepEqual(readFee(t), { state: "none", label: NO_FEE, usd: 0 }, t);
  for (const t of ["$95 or $150 each way", "$50 to $60", "$50–$60 each way", "50-60 USD"]) assert.deepEqual(readFee(t), { state: "known", label: t, usd: null }, t);
});
test("an unknown fee stays unknown: nothing, a sentence, or a phone number", () => {
  for (const t of [null, undefined, "", "Cabin pet fee: not published as a fixed amount on pages we could verify — confirm when booking", "In-cabin pet fee: non-refundable per segment; higher without advance reservation — call 651-905-2737 for the current dollar amount",
    "Delta cabin pet fee", "No fee listed on the airline's page", "No charge shown online"]) assert.deepEqual(readFee(t), { state: "unknown", label: CONFIRM_FEE, usd: null }, String(t));
});
test("a service dog: no fee on U.S. airlines, not known on any other or on a trip that includes one", () => {
  for (const a of ["United", "Delta", "Alaska Airlines", "Hawaiian Airlines", "Allegiant", "Sun Country"]) assert.equal(serviceDogFee([a]).state, "none", a);
  for (const a of [["Air Canada"], ["Aeroméxico"], ["Other / not sure yet"], [], [null], ["United", "Air Canada"]]) assert.equal(serviceDogFee(a).state, "unknown", String(a));
});
test("the comparison and the result read the same fee", () => {
  const rows = [feeRow("United", "$150 each way"), feeRow("Sun Country", "In-cabin pet fee: non-refundable per segment; call 651-905-2737")];
  const u = tripFacts(rows, pet); assert.deepEqual([u.fee, u.feeState, u.feeLabel, u.feeUsd], ["$150 each way", "known", "$150 each way", 150]);
  assert.equal(tripFacts(rows, { ...pet, airline: "Sun Country" }).feeLabel, CONFIRM_FEE);
  assert.equal(tripFacts([], pet).feeState, "unknown"); // no rule on file is not "no fee"
  const s = tripFacts(rows, dog); assert.deepEqual([s.fee, s.feeState], [NO_FEE, "none"]); // the ordinary $150 pet fee is not the service dog's
  assert.equal(tripFacts([], { ...dog, airline: "Air Canada" }).feeLabel, CONFIRM_FEE);
  assert.equal(tripFacts([], { ...dog, connecting: true, second_airline: "Air Canada" }).feeState, "unknown");
  assert.equal(tripFacts([], { ...dog, connecting: false, second_airline: "Air Canada" }).feeState, "none"); // left over from an earlier answer
  assert.equal(tripFacts(rows, { ...pet, pet_travel: "hold" }).feeLabel, null);
});

const a = (name, over) => ({ name, key: "go", easy: false, steps: 4, feeState: "known", feeUsd: 100, ...over });
test("order: easier first, then the lower known fee, then unknown; not allowed at the end", () => {
  const got = sortAirlines([a("No", { key: "no", feeUsd: 10 }), a("Ask", { key: "check", feeState: undefined, feeUsd: undefined }), a("Unknown", { feeState: "unknown", feeUsd: null }), a("Dear", { feeUsd: 150 }), a("Cheap", { feeUsd: 95 }), a("Easy", { easy: true, feeUsd: 200 })]);
  assert.deepEqual(sortAirlines([a("Ask", { key: "check" }), a("Two", { key: "takes", feeUsd: 150 }), a("One", { key: "takes", feeUsd: 95 })]).map((x) => x.name), ["One", "Two", "Ask"]);
  assert.deepEqual(got.map((x) => x.name), ["Easy", "Cheap", "Dear", "Unknown", "Ask", "No"]);
});
test("the sentence about the order says only what the list shows", () => {
  const note = (l) => orderNote(sortAirlines(l)), none = { feeState: "none", feeUsd: 0 };
  assert.equal(note([a("A", none), a("B", none), a("C", none)]), ""); // Nima's screen: every airline the same
  assert.equal(note([a("A", { feeUsd: 50 }), a("B", { feeUsd: 150 })]), "Lowest fee first.");
  assert.equal(note([a("A", { feeUsd: 50 }), a("B", { feeUsd: 150 }), a("C", { feeState: "unknown", feeUsd: null })]), "Lowest known fee first.");
  assert.equal(note([a("A", { easy: true, feeUsd: 150 }), a("B", { feeUsd: 100 })]), "Easiest first, then lowest fee."); // the $100 airline is below, and the sentence allows for it
  assert.equal(note([a("A", { easy: true }), a("B", {})]), "Easiest first.");
  const from = (name, t) => { const f = readFee(t); return a(name, { feeState: f.state, feeUsd: f.usd }); };
  const three = [from("Range", "$0–$150 each way"), from("Fifty", "$50 each way"), from("Ninety", "$95 each way")];
  assert.deepEqual(sortAirlines(three).map((x) => x.name), ["Fifty", "Ninety", "Range"]); assert.equal(note(three), ""); // was first in the list, as $0
  assert.equal(note([a("A", { feeUsd: 100 }), a("B", { feeUsd: 150 }), a("Range", { feeUsd: null })]), ""); // a known fee we can't rank: no claim
  assert.equal(note([a("A", { feeState: "unknown", feeUsd: null }), a("B", { feeState: "unknown", feeUsd: null })]), "");
  assert.equal(note([a("A", {}), a("B", { key: "no", feeUsd: 10 })]), ""); assert.equal(note([]), "");
});

test("Pet Vault covers a service dog on one airline inside the mainland, and nothing wider", () => {
  const yes = (over) => assert.equal(dotFormOnlyTrip({ ...dog, ...over }), true, JSON.stringify(over)), no = (over) => assert.equal(dotFormOnlyTrip({ ...dog, ...over }), false, JSON.stringify(over));
  yes({}); yes({ connecting: true, stop: ORD }); yes({ connecting: true, stop: ORD, second_airline: "United" });
  no({ role: "Pet" }); no({ esa: true }); no({ destination: HNL }); no({ origin: YVR }); no({ connecting: true, stop: YVR }); no({ connecting: true, stop: HNL }); no({ connecting: true, stop: ORD, second_airline: "Delta" }); no({ destination: "" }); no({ destination: "Atlantis" });
  assert.equal(dotFormOnlyTrip(null), false);
});
test("the flight home counts when it is known", () => {
  const back = { ...dog, leg_choice: "return", return_airline: "United", return_connecting: false };
  assert.equal(dotFormOnlyTrip(back), true); assert.equal(dotFormOnlyTrip({ ...dog, round_trip: true }), true);
  assert.equal(dotFormOnlyTrip({ ...back, return_airline: "Delta" }), false); assert.equal(dotFormOnlyTrip({ ...back, return_connecting: true, return_stop: YVR }), false);
  assert.equal(dotFormOnlyTrip({ ...back, return_connecting: true, return_stop: ORD, return_second_airline: "Delta" }), false);
});
test("the notice names Pet Vault on a covered trip and the Travel Pass on any other", () => {
  const soon = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), later = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10), rows = [feeRow("United", "x")];
  for (const date of [soon, later]) {
    const say = (trip) => tripVerdict({ rows, trip: { ...trip, date, petName: "your service dog" }, stepCount: 6, dotOnly: dotFormOnlyTrip(trip), sure: true }).text;
    assert.match(say(dog), /^6 steps to do .*This trip doesn't need a Travel Pass\. Pet Vault fills in the DOT form\.$/); assert.doesNotMatch(say(dog), /Your Travel Pass/);
    assert.match(say({ ...dog, destination: HNL }), /Your Travel Pass walks you through each one/); assert.match(say(pet), /Your Travel Pass walks you through each one/);
  }
  for (const easy of [true, false]) for (const stepCount of [0, 1, 6]) { const v = tripVerdict({ rows, trip: { ...pet, date: later, petName: "your dog" }, stepCount, easy }); assert.equal(v.key, "check"); assert.doesNotMatch(`${v.title} ${v.text}`, /can fly|all set|you're set/i); } // nobody stands behind it: never a yes
  assert.equal(tripVerdict({ rows: [], trip: { ...dog, petName: "your service dog" }, stepCount: 0, dotOnly: true }).key, "check"); // no rules on file: still not a yes
});
