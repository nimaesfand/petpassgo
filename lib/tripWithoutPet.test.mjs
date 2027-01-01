// A saved trip without a pet stays without one until its owner chooses, and is never charged for again.
import test from "node:test";
import assert from "node:assert/strict";
import { decideLink, pickTripPet, tripPetChoices } from "./tripPet.js";
import { tripBelongsToPet } from "./petExtras.js";
import { saveCheckoutTrip } from "./tripCheckout.js";

const OWNER = "o", BENNY = { id: "b", user_id: OWNER, name: "Benny", animal_type: "Dog", role: "Service animal" }, LUNA = { id: "l", user_id: OWNER, name: "Luna", animal_type: "Dog", role: "Pet" }, MILO = { id: "m", user_id: OWNER, name: "Milo", animal_type: "Cat", role: "Pet" };
test("matching pets are offered, never chosen, by animal AND by role", () => {
  const t = (over) => ({ id: "t", user_id: OWNER, pet_id: null, animal_type: "Dog", role: "Pet", ...over }), ids = (trip, pets = [BENNY, LUNA, MILO]) => { const r = tripPetChoices(pets, trip); assert.equal(r.preselected, null); return r.choices.map((p) => p.id); };
  assert.deepEqual(ids(t()), ["b", "l"]); assert.deepEqual(ids(t({ role: "Service animal" })), ["b"]); assert.deepEqual(ids(t({ animal_type: "Cat" })), ["m"]); assert.deepEqual(ids(t(), [LUNA]), ["l"]); assert.deepEqual(ids(t({ pet_id: "x" })), []);
  assert.equal(tripPetChoices([LUNA], t({ role: "Service animal" })).state, "none_eligible"); assert.equal(tripPetChoices([], t(), "failed").state, "failed");
  assert.equal(pickTripPet([LUNA], t()), null); assert.equal(tripBelongsToPet(t(), "l"), false); assert.equal(tripBelongsToPet(t({ pet_id: "l" }), "l"), true);
});
test("a link is written only for the owner's own matching pet, and never over a newer choice", () => {
  const trip = { id: "t", user_id: OWNER, pet_id: null, animal_type: "Dog", role: "Service animal" }, go = (over, pet, expected = null) => decideLink({ userId: OWNER, trip: { ...trip, ...over }, pet, expected });
  assert.equal(go({}, BENNY).action, "write"); assert.equal(go({}, LUNA).reason, "role"); assert.equal(go({}, MILO).reason, "species"); assert.equal(go({}, { ...BENNY, user_id: "x" }).reason, "pet"); assert.equal(go({ user_id: "x" }, BENNY).reason, "trip");
  assert.equal(go({ pet_id: "other" }, BENNY).reason, "changed"); assert.equal(go({ pet_id: "b" }, BENNY).action, "already");
});
test("planning the same trip again: a paid one is refused before checkout, an unpaid one is reused without a new pet", async () => {
  const answers = { origin: "LAX", destination: "JFK", airline: "United", date: "2027-02-12", animal: "Dog", role: "Pet" };
  for (const paid of [true, false]) {
    const writes = [], q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "t", paid }, error: null }), update: (p) => { writes.push(p); return q; }, insert: () => { throw new Error("a second trip"); }, then: (f) => Promise.resolve({ data: null, error: null }).then(f) };
    const r = await saveCheckoutTrip({ from: () => q }, { userId: "me", baseTrip: { pet_id: "luna" }, extras: { connecting: false }, answers });
    assert.equal(r.trip.id, "t"); assert.equal(!!r.paid, paid); assert.ok(writes.every((w) => !("pet_id" in w))); assert.equal(writes.length, paid ? 0 : 1);
  }
});
