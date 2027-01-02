// May this trip be sold a Travel Pass, or opened with Pet Vault, on the live site? The same rules as the held Vault version
// (lib/saleGuard.js, unchanged), fed from what the live database can hold. Decided on the server; the browser's word is never used.
// Held: round trips, connections, anything not saved whole, past dates, and any flight whose rules aren't sourced and dated.
// The live database has no column for "one way", for the flight home's details or for who flies each plane, so a trip passes only when
// the record shows one direct flight. A trip that is already unlocked is never touched.
// Pure except loadGuardRows, which only reads rules.
import { airlinePickerName, OTHER_AIRLINE } from "./airlines.js";
import { checkoutKeyFromAnswers, tripToCheckoutAnswers } from "./checkoutKey.js";
import { dotFormOnlyTrip } from "./serviceTrip.js";
import { findAirport } from "./airports.js";
import { saleDecision } from "./saleGuard.js";
import { loadGuardRows } from "./tripRules.js";

export const VAULT_COVERS = "This trip doesn't need a Travel Pass. Pet Vault fills in your service dog's DOT form.";
const CONNECTION = "We can't check trips with a stop yet, so we won't sell you a pass for one. Email support@petpassgo.com and we'll help.";

const ENTRY = "We can't check every entry rule for this trip yet, so we won't sell you a pass for it. Email support@petpassgo.com and we'll help.";
const DOG = "We can't check every rule for this trip yet, so check them with the airline. Pet Vault can still fill in your DOT form.";
const HAWAII = new Set(["HNL", "OGG", "KOA", "LIH", "ITO", "MKK", "LNY", "JHM"]);
// Known gaps in the live rules: a treatment line is missing for Hawaii, and a service dog's steps leave out entry rules outside the
// U.S. mainland. These trips are held until the founder approves the missing lines.
const entryGap = (t) => { const ends = [t.origin, t.destination].map(findAirport); return ends.some((a) => HAWAII.has(a?.code)) || (t.role === "Service animal" && ends.some((a) => a?.country !== "US")); };

// "Operated by" another airline: its own pet rules apply, so they are needed too.
function operatingFrom(snapshot, airline) {
  const c = snapshot?.codeshare;
  if (!c || !airline || airlinePickerName(snapshot.airline, snapshot.airline_iata) !== airline) return null;
  const op = airlinePickerName(c.airline_name, c.airline_iata), name = op && op !== OTHER_AIRLINE ? op : String(c.airline_name || c.airline_iata || "").trim();
  return name && name !== airline ? name.slice(0, 80) : null;
}

// key = the fingerprint of the owner's answers, made when the trip was saved. If the saved trip no longer gives the same one, a part was
// left out (a return date, a stop), and the trip isn't what the owner asked about.
// -> { trip } | { held: { reason, message } }
export function checkedTrip(row, key) {
  const back = !!(row?.return_date || row?.return_flight_number);
  const stop = !!(row?.connecting || row?.second_airline || (Array.isArray(row?.segments) && row.segments.length > 1));
  if (back) return { held: saleHold("return_hold") };
  if (stop) return { held: { reason: "connection", message: CONNECTION } };
  const said = { ...tripToCheckoutAnswers(row), leg_choice: null };
  if (key && key === checkoutKeyFromAnswers(said)) return { held: saleHold("shape") }; // everything is there except an answer to "one way or round trip?"
  const whole = !!key && key === checkoutKeyFromAnswers({ ...said, leg_choice: "one_way" });
  return whole ? { trip: { ...row, trip_shape: "one_way", operating_airline: operatingFrom(row.flight_snapshot, row.airline) } } : { held: saleHold("details") };
}
const TEXT = {
  shape: "Tell us if this trip is one way or if you fly back too. Plan it again and choose one.",
  return_hold: "We can't check the flight home yet, so round trips aren't for sale right now. Email support@petpassgo.com and we'll help.",
  details: "Some details of this trip are missing. Plan it again so every flight is included.",
};
const saleHold = (reason) => ({ reason, message: TEXT[reason] });

// -> null (fine) | { reason, message, included? }
export async function liveTripHold(sb, row, key) {
  const c = checkedTrip(row, key);
  if (c.held) return c.held;
  if (entryGap(c.trip)) return { reason: "entry", message: ENTRY };
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const sale = saleDecision({ trip: c.trip, rows: await loadGuardRows(sb, c.trip), today });
  // A service dog's mainland trip is never sold a pass. But it is only "included" when we can stand behind the trip: otherwise it is held, and
  // says so, whatever the DOT form in Pet Vault can still do.
  const dog = dotFormOnlyTrip(tripToCheckoutAnswers(c.trip));
  if (sale.ok) return dog ? { reason: "included", message: VAULT_COVERS, included: true } : null;
  return { reason: sale.reason, message: dog && ["not_covered", "entry"].includes(sale.reason) ? DOG : sale.message };
}
