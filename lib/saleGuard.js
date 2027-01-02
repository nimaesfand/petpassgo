// May this SAVED trip be sold a Travel Pass, or unlocked with Pet Vault? One answer for signed-in checkout, guest checkout, the
// Vault unlock and the preview, worked out on the server from the saved row and the rules it loaded itself. The browser's word is
// never used. Anything unanswered, unreadable, contradictory or not covered is a "hold": no sale and no unlock.
// It never touches a trip that is already paid: existing passes, checklists and access stay exactly as they are.
// Pure: no network, no database, no Stripe.
import { validISO } from "./dateStatus.js";
import { routeAllowed } from "./airports.js";
import { requirementAirline } from "./airlines.js";
import { ruleMatchesSegment } from "./segments.js";
import { airlinePapers, entryRules } from "./ruleScope.js";

// Round trips stay on hold until the flight home is shown and checked in the pass itself and the whole path has been verified
// end to end (founder direction, Assignment 004). This is a constant on purpose: no setting or request can switch it.
export const RETURN_TRIPS_VERIFIED = false;

const MESSAGE = {
  shape: "Tell us if this trip is one way or if you fly back too.",
  details: "Some details of this trip are missing. Plan it again so every flight is included.",
  dates: "This trip's dates need checking.",
  past: "This trip's date has passed.",
  route: "Trips are in the United States, Canada, and Mexico.",
  rules_unavailable: "We couldn't load the rules for this trip. Please try again in a few minutes.",
  travel_mode: "Tell us if your pet flies in the cabin or in the hold. We can't check the trip without it.",
  blocked: "This airline doesn't take a pet this way on this flight, so we won't sell you a pass for it.",
  not_covered: "We can't check every flight on this trip yet, so we won't sell you a pass for it. Email support@petpassgo.com and we'll help.",
  entry: "We can't check every entry rule for this trip yet, so we won't sell you a pass for it. Ask your vet or USDA about your destination's own rules.",
  return_hold: "We can't check the flight home yet, so round trips aren't for sale right now. Email support@petpassgo.com and we'll help.",
};
const hold = (reason, extra = {}) => ({ ok: false, reason, message: MESSAGE[reason], ...extra });

const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);

// Every flight on the trip, in order: { origin, destination, airline, date, mode, direction }.
// -> { state: "ok", legs } | { state: "shape" | "details" | "dates" }
export function tripLegsOf(trip) {
  const t = trip || {};
  if (t.trip_shape !== "one_way" && t.trip_shape !== "round_trip") return { state: "shape" };
  const back = list(t.return_segments);
  if (t.trip_shape === "one_way" && (t.return_date || back.length)) return { state: "details" };
  if (!t.origin || !t.destination || !t.airline || /not sure/i.test(t.airline)) return { state: "details" };
  if (!validISO(t.travel_date)) return { state: "dates" };
  const stored = list(t.segments);
  if ((t.connecting || t.second_airline) && stored.length < 2) return { state: "details" };
  const mode = t.role !== "Service animal" && (t.pet_travel === "cabin" || t.pet_travel === "hold") ? t.pet_travel : null;
  const out = stored.length > 1 ? stored.map((s) => ({ ...s, direction: "outbound" })) : [{ origin: t.origin, destination: t.destination, airline: t.airline, date: t.travel_date, mode, direction: "outbound" }];
  if (out[0].origin !== t.origin || out[out.length - 1].destination !== t.destination || out[0].airline !== t.airline) return { state: "details" };
  const legs = [...out];
  if (t.trip_shape === "round_trip") {
    if (!validISO(t.return_date)) return { state: "dates" };
    if (!back.length) return { state: "details" };
    if (String(back[0].date || "").slice(0, 10) !== String(t.return_date).slice(0, 10)) return { state: "details" };
    legs.push(...back.map((s) => ({ ...s, direction: "return" })));
  }
  if (legs.some((l) => !l.origin || !l.destination || !l.airline || /not sure/i.test(l.airline))) return { state: "details" };
  for (let i = 0; i < legs.length; i++) {
    const d = validISO(legs[i].date);
    if (!d || (i > 0 && d < validISO(legs[i - 1].date))) return { state: "dates" };
    if (i > 0 && legs[i - 1].direction === legs[i].direction && legs[i - 1].destination !== legs[i].origin) return { state: "details" };
  }
  return { state: "ok", legs };
}

// Airlines whose rules this trip needs, including an operating airline that differs from the one on the ticket.
export function airlinesNeeded(trip) {
  const r = tripLegsOf(trip);
  if (r.state !== "ok") return [];
  const names = [...r.legs.flatMap((l) => [l.airline, l.operating_airline]), trip.operating_airline, trip.return_operating_airline].filter(Boolean);
  // "Any" brings the federal service-dog form and the entry rules of the place the pet flies to, which are the same for every airline.
  return [...new Set([...names.map((n) => requirementAirline(n)), "Any"])];
}

// What has to be known about EVERY flight before a pass is sold for it: the subjects the pass itself is built around. One sourced
// rule about the fee says nothing about the carrier or the health papers. `any` marks the one federal form that is the same for all
// airlines. How old a "last checked" date may be is NOT decided here: that policy is still open, and a date only has to exist.
const KINDS = {
  fee: { re: /^PET FEE/ }, booking: { re: /BOOKING/ }, carrier: { re: /KENNEL|CARRIER|LIMITS/ },
  hold: { re: /CARGO|HOLD/ }, connection: { re: /CONNECTION/ }, form: { re: /REQUIRED FORM|SERVICE ANIMAL/, any: true }, submission: { re: /SUBMISSION/ },
};
export function kindsNeeded(trip, leg, connecting) {
  const base = trip?.role === "Service animal" ? ["form", "submission", "entry"] : ["fee", "booking", "carrier", "health", "entry", ...(leg?.mode === "hold" ? ["hold"] : [])];
  return connecting ? [...base, "connection"] : base;
}

// Which needed subjects have no rule for THIS airline and route with an official web source and a last-checked date.
export function missingKinds(leg, airline, rows, trip, connecting) {
  const good = (rows || []).filter((r) => r && /^https:\/\//i.test(String(r.source_url || "").trim()) && validISO(String(r.verified_at || "").slice(0, 10)));
  const mine = good.filter((r) => r.airline !== "Any" && ruleMatchesSegment(r, { ...leg, airline }, trip, 0));
  // Health papers and entry rules need a reviewed answer for this place, pet and cabin or hold. A rule that only looks right isn't one.
  const answered = { health: () => airlinePapers(mine, leg, trip) !== "unknown", entry: () => entryRules(good, leg, trip).state !== "unknown" };
  return kindsNeeded(trip, leg, connecting).filter((k) => answered[k] ? !answered[k]() : !good.some((r) => KINDS[k].re.test(String(r.category || "").toUpperCase())
    && (r.airline !== "Any" ? ruleMatchesSegment(r, { ...leg, airline }, trip, 0) : KINDS[k].any === true && ruleMatchesSegment(r, { ...leg, airline }, trip, 0))));
}

// -> [{ origin, destination, airline, operator, direction, covered, missing: [...] }]
// On a connecting trip the airline that flies each plane has to be known, flight by flight: a partner can have its own pet rules.
// "Not known" is its own answer (operator: null) and is never treated as "the same airline".
export function legCoverage(trip, rows) {
  const r = tripLegsOf(trip);
  if (r.state !== "ok") return [];
  const count = { outbound: 0, return: 0 }; r.legs.forEach((l) => { count[l.direction]++; });
  const seen = { outbound: 0, return: 0 };
  return r.legs.map((leg) => {
    const first = seen[leg.direction]++ === 0, connecting = count[leg.direction] > 1;
    const operator = leg.operating_airline || (first ? (leg.direction === "return" ? trip.return_operating_airline : trip.operating_airline) : null) || null;
    const missing = [...new Set([leg.airline, ...(operator && operator !== leg.airline ? [operator] : [])].flatMap((airline) => missingKinds(leg, airline, rows, trip, connecting)))];
    if (connecting && !operator) missing.push("operator");
    return { origin: leg.origin, destination: leg.destination, airline: leg.airline, operator, direction: leg.direction, covered: missing.length === 0, missing };
  });
}

// rows: the rules the server loaded for airlinesNeeded(trip), or null when they could not be loaded.
export function saleDecision({ trip, rows, today }) {
  const legs = tripLegsOf(trip);
  if (legs.state !== "ok") return hold(legs.state);
  if (!validISO(today) || validISO(trip.travel_date) < today) return hold(validISO(today) ? "past" : "dates");
  if (legs.legs.some((l) => !routeAllowed(l.origin, l.destination))) return hold("route");
  if (!Array.isArray(rows)) return hold("rules_unavailable");
  // How the pet flies has to be known. Nobody is asked that about the flight home yet, and a round trip is held for that reason below.
  const unsaid = (way) => trip.role !== "Service animal" && legs.legs.some((l) => l.direction === way && l.mode !== "cabin" && l.mode !== "hold");
  if (unsaid("outbound")) return hold("travel_mode");
  // The airline's own "no" comes before anything we know about its rules.
  if (legs.legs.some((l) => rows.some((r) => r && (r.blocks === "all" || (!!r.blocks && r.blocks === (l.mode || "cabin"))) && ruleMatchesSegment(r, l, trip, 0)))) return hold("blocked");
  const coverage = legCoverage(trip, rows);
  // Everything about the airline is known, and only the destination's own rule isn't: say exactly that.
  if (coverage.some((c) => !c.covered)) return hold(coverage.every((c) => c.missing.every((k) => k === "entry")) ? "entry" : "not_covered", { coverage });
  if (trip.trip_shape === "round_trip" && !RETURN_TRIPS_VERIFIED) return hold("return_hold", { coverage });
  if (unsaid("return")) return hold("travel_mode");
  return { ok: true, reason: null, message: "", coverage };
}

// Checkout pages this owner already has at Stripe for the same trip. A finished one means the money is in or on its way, so a second
// page must not open; an open one is closed first, so two tabs cannot both be paid. (Two requests at the very same instant can
// still both pass: closing that gap needs the one-open-attempt rule in the database, which is not authorized yet.)
// -> { paid: boolean, expire: [session ids] }
export function earlierCheckouts(sessions, tripId) {
  const mine = (sessions || []).filter((s) => s && tripId && s.metadata?.trip_id === tripId);
  return { paid: mine.some((s) => s.status === "complete"), expire: mine.filter((s) => s.status === "open").map((s) => s.id) };
}
