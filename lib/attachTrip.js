// Puts a trip that a guest has ALREADY paid for on their account, exactly as it was bought, and shows that it is there by reading it back.
//   * "paid" is only ever set on a row that is still unpaid, in the same statement. If another worker got there first, the row is read again
//     and judged by its payment: the same purchase is finished, a different one is left exactly as it is and a person decides.
//   * A trip that is already unlocked is never rewritten.
//   * Nothing is left out to make a write succeed, and no pet is put on it here: the owner chooses in My Trips.
// trip: the itinerary that was bought. key: the key it is saved under. held: why it can't be opened (an older page), or null.
// -> { tripId, person: null | "trip_twice" | "trip_held" }. Anything else is an error: the purchase stays open and is tried again.
import { tripPrint } from "./tripPrint.js";

export async function attachTrip(sb, { userId, trip, key, paidAt, sessionId, held = null }) {
  if (!sessionId) throw new Error("no payment to attach the trip to");
  const opened = held ? { paid: false } : { paid: true, paid_at: paidAt, stripe_checkout_session_id: sessionId };
  const status = trip.segments?.length || trip.connecting ? "checking" : "ready";
  const find = async () => { const { data, error } = await sb.from("trips").select("*").eq("user_id", userId).eq("checkout_key", key).maybeSingle(); if (error) throw error; return data; };
  // Only what the purchase itself holds is compared: one made before a detail was asked for doesn't have it.
  const kept = (row) => Object.fromEntries([...Object.keys(trip), "checkout_key"].map((k) => [k, row[k]]));
  const whole = (row) => { if (tripPrint(kept(row)) !== tripPrint({ ...trip, checkout_key: key })) throw new Error("the trip on file differs from the one that was bought"); return row.id; };
  for (let turn = 0; turn < 4; turn++) {
    const row = await find();
    if (!row) {
      const { data, error } = await sb.from("trips").insert({ ...trip, user_id: userId, checkout_key: key, status, ...opened }).select("*").single();
      if (error?.code === "23505") continue; // somebody just made it: read it and decide again
      if (error) throw error;
      return { tripId: whole(data), person: held ? "trip_held" : null };
    }
    if (row.paid) return row.stripe_checkout_session_id === sessionId ? { tripId: whole(row), person: null } : { tripId: row.id, person: "trip_twice" };
    if (held) return { tripId: row.id, person: "trip_held" };
    const { data, error } = await sb.from("trips").update({ ...trip, checkout_key: key, status, ...opened }).eq("id", row.id).eq("user_id", userId).eq("paid", false).select("*").maybeSingle();
    if (error) throw error;
    if (data) return { tripId: whole(data), person: null };
    // Nothing matched: the row changed, or went away, between reading and writing. Read it again.
  }
  throw new Error("the trip kept changing while it was being opened");
}
