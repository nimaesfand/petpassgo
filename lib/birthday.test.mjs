// A birthday is kept as well as it is known. Nothing is made up, and nothing lies in the future.
import test from "node:test";
import assert from "node:assert/strict";
import { bornText, fromMadeUpDate, fullBirth, knownBirth, knownText, pickedBirth } from "./birthday.js";
const NOW = new Date(2027, 0, 1, 20, 0, 0);
test("what was picked", () => {
  const p = (year, month) => pickedBirth({ year, month }, NOW);
  assert.deepEqual(p("", ""), { known: "" }); assert.deepEqual(p("2021", ""), { known: "2021" }); assert.deepEqual(p("2021", "April"), { known: "2021-04" }); assert.deepEqual(p("2027", "January"), { known: "2027-01" }, "this month"); assert.deepEqual(p("2027", ""), { known: "2027" });
  assert.match(p("", "April").error, /year/); assert.match(p("2027", "February").error, /future/); assert.match(p("2027", "December").error, /future/);
});
test("what the server takes", () => { for (const x of ["2021", "2021-04", "2027-01"]) assert.equal(knownBirth(x, NOW), x); for (const x of ["2028", "2027-02", "2021-13", "2021-00", "2021-04-15", "1800", "x", "", null, {}]) assert.equal(knownBirth(x, NOW), ""); });
test("passports saved before keep only what is certain", () => { assert.equal(fromMadeUpDate("2021-06-15", NOW), "2021"); assert.equal(fromMadeUpDate("2021-04-15", NOW), "2021-04"); assert.equal(fromMadeUpDate("2027-12-15", NOW), ""); assert.equal(fromMadeUpDate("2021-04-03", NOW), ""); });
test("a full date is a real one and not in the future", () => { assert.equal(fullBirth("2024-02-29", "2027-01-01"), "2024-02-29"); for (const x of ["2023-02-29", "2027-01-02", "2021-04", ""]) assert.equal(fullBirth(x, "2027-01-01"), ""); });
test("how it reads", () => { assert.equal(knownText("2021-04"), "Apr 2021"); assert.equal(knownText("2021"), "2021"); assert.equal(knownText(null), ""); assert.equal(bornText({ date_of_birth: "2021-04-03", birth_known: "2021" }, (v) => `full ${v}`), "full 2021-04-03"); assert.equal(bornText({ birth_known: "2021-04" }, String), "Apr 2021"); assert.equal(bornText({}, String), ""); });

test("the passport checklist, its count and the next step agree about a partly known birthday", async () => {
  const { passportHas, passportMissing, passportReady } = await import("./petProfile.js");
  const all = { photo_url: "p", name: "Maple", breed: "Beagle", weight_lb: 20, sex: "Female", emergency_contact_name: "J", emergency_contact_phone: "1" };
  for (const birth of [{ birth_known: "2021" }, { birth_known: "2021-04" }, { date_of_birth: "2021-04-02" }]) { assert.equal(passportHas({ ...all, ...birth }, "date_of_birth"), true); assert.deepEqual(passportMissing({ ...all, ...birth }), []); assert.equal(passportReady({ ...all, ...birth }), true); }
  assert.equal(passportHas(all, "date_of_birth"), false); assert.equal(passportReady(all), false); assert.equal(passportHas({ birth_known: "2021" }, "weight_lb"), false);
});
