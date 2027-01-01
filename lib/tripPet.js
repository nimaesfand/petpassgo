// Which pet a trip belongs to. THE RULE (founder decision, Dec 31): a trip belongs to a pet only when the owner chose that pet.
// Nothing here ever picks a pet for the owner: not "the only pet", not "the only pet of that animal type", not "the first pet".
// Pure: no network, no React.

// The pet a trip is explicitly linked to, or null. An unlinked trip is always null, whatever pets the owner has.
export function pickTripPet(pets, trip) {
  const list = Array.isArray(pets) ? pets : [];
  if (!trip || !trip.pet_id) return null;
  return list.find((p) => p.id === trip.pet_id) || null;
}

// Owning a pet does not make it the right pet for a trip. A trip is checked for one kind of animal and one role, so only a pet
// that matches may be linked. The rules compare what is SAVED on the pet and on the trip; they never change either.
//   species          the trip is for a dog and this is a cat (or the other way round)
//   species_unknown  the pet has no kind of animal saved, and the trip is for a specific one
//   role             the trip is for a service dog and this pet's profile says Pet or Emotional support animal
// A service dog may be linked to a trip booked under the pet rules: the owner can choose to fly that way.
// A trip saved without an animal or role (older trips) sets no rule for that part.
const word = (v) => String(v || "").trim();
const isServiceRole = (v) => /service/i.test(word(v));
export function petEligibility(pet, trip) {
  if (!pet || !trip) return { ok: false, reason: "missing" };
  const need = word(trip.animal_type).toLowerCase();
  const has = word(pet.animal_type).toLowerCase();
  const service = isServiceRole(trip.role);
  if (need || service) {
    if (!has) return { ok: false, reason: "species_unknown" };
    if (need && has !== need) return { ok: false, reason: "species" };
    if (service && has !== "dog") return { ok: false, reason: "species" };
  }
  if (service && !isServiceRole(pet.role)) return { ok: false, reason: "role" };
  return { ok: true, reason: null };
}

const kindOf = (trip) => (isServiceRole(trip?.role) ? "a service dog" : /^(dog|cat)$/i.test(word(trip?.animal_type)) ? `a ${word(trip.animal_type).toLowerCase()}` : "another kind of animal");
export function ineligibleText(pet, trip, reason) {
  const name = pet?.name || "This pet";
  if (reason === "species_unknown") return `${name}'s profile doesn't say what kind of animal ${name} is.`;
  if (reason === "role") return `This trip is for a service dog, and ${name}'s profile doesn't say that.`;
  return `This trip is for ${kindOf(trip)}, so ${name} isn't listed.`;
}

// What to offer the owner for a trip. `petsStatus` is "ok" or "failed" (the pets could not be read).
//   state "linked"         the trip already has a pet: nothing to choose
//   state "failed"         the pets could not be read: we cannot offer a choice, and say so (this is NOT "no pets")
//   state "none"           the owner has no pets saved yet
//   state "none_eligible"  the owner has pets, but none of them matches this trip
//   state "choose"         every MATCHING pet is offered with NOTHING preselected, even when there is only one
// `excluded` lists the owner's other pets with the reason, so a missing name is explained instead of looking like a fault.
export function tripPetChoices(pets, trip, petsStatus = "ok") {
  const list = Array.isArray(pets) ? pets.filter(Boolean) : [];
  const out = (state, choices = [], excluded = []) => ({ state, needsChoice: state === "choose", choices, excluded, preselected: null });
  if (!trip || trip.pet_id) return out("linked");
  if (petsStatus === "failed") return out("failed");
  if (!list.length) return out("none");
  const choices = [], excluded = [];
  for (const pet of list) {
    const e = petEligibility(pet, trip);
    if (e.ok) choices.push(pet); else excluded.push({ pet, reason: e.reason, text: ineligibleText(pet, trip, e.reason) });
  }
  return out(choices.length ? "choose" : "none_eligible", choices, excluded);
}

// The decision for one link request, from rows the SERVER read for the signed-in owner. The browser's roster is never evidence.
//   expected  the pet the owner's screen showed on the trip when they chose (null for an unlinked trip). If the saved trip has
//             moved on since then, the newer choice is kept and the request is refused.
// -> { action: "write" | "already" | "refuse", status, reason, message }
export function decideLink({ userId, trip, pet, expected = null }) {
  if (!userId || !trip || trip.user_id !== userId) return { action: "refuse", status: 404, reason: "trip", message: "We couldn't find that trip in your account." };
  if (!pet || pet.user_id !== userId) return { action: "refuse", status: 404, reason: "pet", message: "We couldn't find that pet in your account." };
  const saved = trip.pet_id || null;
  if (saved === pet.id) return { action: "already", status: 200, reason: null, message: "" };
  if (saved !== (expected || null)) return { action: "refuse", status: 409, reason: "changed", message: "This trip was linked to another pet after you opened it, so that choice was kept." };
  const e = petEligibility(pet, trip);
  if (!e.ok) return { action: "refuse", status: 422, reason: e.reason, message: ineligibleText(pet, trip, e.reason) };
  return { action: "write", status: 200, reason: null, message: "" };
}
