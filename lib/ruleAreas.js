// Where an airport is, for deciding which rules reach it. Every U.S. airport we offer is listed with its state or territory. An airport
// that isn't listed has NO area, and a trip there is held: it never counts as "somewhere in the U.S.". Adding a U.S. airport to
// lib/airports.js without adding it here therefore holds its trips (and fails a check).
// Pure: no network, no database.
import { findAirport } from "./airports.js";

const BY_STATE = {
  AL: "BHM", AZ: "PHX TUS", AR: "XNA LIT", CA: "LAX SFO SAN SMF SJC OAK SNA BUR ONT PSP FAT", CO: "DEN COS", CT: "BDL", DC: "DCA", FL: "MCO MIA FLL TPA RSW JAX PBI SRQ PIE SFB", GA: "ATL SAV", ID: "BOI",
  IL: "ORD MDW", IN: "IND", KY: "CVG SDF", LA: "MSY", MA: "BOS", MD: "BWI", ME: "PWM", MI: "DTW", MN: "MSP", MO: "STL MCI", NC: "CLT RDU", NE: "OMA", NJ: "EWR", NM: "ABQ", NV: "LAS RNO", NY: "JFK LGA BUF ROC SYR ALB",
  OH: "CLE CMH", OK: "OKC TUL", OR: "PDX MFR", PA: "PHL PIT", RI: "PVD", SC: "CHS GSP", TN: "BNA MEM TYS", TX: "DFW IAH AUS DAL HOU SAT ELP", UT: "SLC", VA: "IAD RIC", WA: "SEA GEG", WI: "MKE",
  HI: "HNL OGG KOA LIH ITO MKK LNY JHM", AK: "ANC FAI JNU KTN SIT BET OME OTZ", PR: "SJU BQN PSE", VI: "STT STX", GU: "GUM", MP: "SPN", AS: "PPG",
};
const STATE = new Map(Object.entries(BY_STATE).flatMap(([s, codes]) => codes.split(" ").map((c) => [c, s])));
const APART = { HI: "US-HI", AK: "US-AK", PR: "US-PR", VI: "US-VI", GU: "US-GU", MP: "US-MP", AS: "US-AS" };

// The 48 connected states and D.C. are one area for an airline's rule; each state's own rule is a separate question.
export const MAINLAND = "US-48";

// -> { area: "US-48" | "US-HI" | "US-AK" | "US-PR" | "US-VI" | ... | "CA" | "MX" | another country code, state } | null when we can't say
export function placeOf(label) {
  const a = findAirport(label);
  if (!a) return null;
  if (a.country !== "US") return a.country ? { area: a.country, state: null } : null;
  const state = STATE.get(a.code);
  return state ? { area: APART[state] || MAINLAND, state } : null;
}
export const areaOf = (label) => placeOf(label)?.area || null;
