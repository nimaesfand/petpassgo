// Is this a service-dog trip that Pet Vault covers without a Travel Pass? One answer for the notice, the step list and the button.
// A service dog on one airline, inside the U.S. mainland (every airport, including a connection, is in the U.S. and not in Hawaii),
// only needs the DOT form, which Pet Vault fills in (Nima, Nov 29). Anything else (abroad, Hawaii, a change of airline) needs a
// Travel Pass. Pure. It decides wording and which button is shown; it opens nothing and sells nothing.
import { findAirport } from "./airports.js";

const HAWAII = new Set(["HNL", "OGG", "KOA", "LIH", "ITO", "MKK", "LNY", "JHM"]);

export function dotFormOnlyTrip(answers) {
  const a = answers || {};
  if (a.role !== "Service animal" || a.esa) return false;
  const home = a.leg_choice === "return" || a.round_trip === true; // the flight home counts too, when its details are known
  const codes = [a.origin, a.destination, ...(a.connecting && a.stop ? [a.stop] : []), ...(home && a.return_connecting && a.return_stop ? [a.return_stop] : [])];
  const airports = codes.map((c) => findAirport(c));
  if (airports.some((x) => !x)) return false;
  const others = [a.connecting && a.second_airline, home && a.return_airline, home && a.return_connecting && a.return_second_airline].filter(Boolean);
  if (others.some((name) => name !== a.airline)) return false;
  return airports.every((x) => x.country === "US" && !HAWAII.has(x.code));
}
