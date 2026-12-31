// What an airline charges to bring this animal, read once and shown the same way in the airline comparison and in the trip result.
// Three answers, never mixed up: "none" (we know there is no fee), "known" (we have an amount), "unknown" (we say so).
// Pure: no network.
import { airlineCountry } from "./airlines.js";

export const NO_FEE = "No airline pet fee";
export const CONFIRM_FEE = "Confirm when booking";
const UNKNOWN = { state: "unknown", label: CONFIRM_FEE, usd: null };
const NONE = { state: "none", label: NO_FEE, usd: 0 };

const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const MONEY = new RegExp(String.raw`(?:\$\s?${NUM}|\b(?:USD|CAD|MXN)\s?${NUM}|\b${NUM}\s?(?:USD|CAD|MXN)\b)`, "i");
// One plain U.S. dollar amount can be ranked. A range, "up to", "from" or another currency can't be compared fairly.
const PHRASE = new RegExp(String.raw`(?:(?:up to|from|starting at)\s+)?${MONEY.source}(?:\s?(?:-|–|to)\s?\$?${NUM})?(?:\s?(?:USD|CAD|MXN)\b)?(?:\s+(?:each way|one way|per segment|per flight|round trip))?`, "i");

// text: a fee title from the airline rules, such as "$125 each way ($35 between Hawaiian Islands)".
export function readFee(text) {
  const t = String(text ?? "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^(?:cabin pet fee|pet on board|in-cabin pet fee|international in-cabin pet fee|pet fare|pet fee):\s*/i, "").replace(/\s+/g, " ").trim();
  if (!t) return UNKNOWN;
  if (/^(?:US)?\$\s?0(?:\.0+)?(?![\d.,]*\d)/i.test(t) || /^no (?:airline )?(?:cabin )?(?:pet )?(?:fee|charge)\b(?! (?:listed|published|shown|found|amount))/i.test(t)) return NONE;
  const amount = t.match(PHRASE)?.[0]?.trim();
  if (!amount) return UNKNOWN; // a phone number or a sentence without an amount is not a fee
  const clause = t.split(/\s*(?:,(?!\d)|;| — | - charged)\s*/)[0];
  const label = clause.length <= 34 && MONEY.test(clause) ? clause : amount;
  const plain = !/\b(?:CAD|MXN)\b|\bCA\/|C\$|up to|from|starting at|round trip/i.test(clause) && !new RegExp(String.raw`${NUM}\s?(?:-|–|to)\s?\$?\d`, "i").test(amount);
  const usd = plain ? Number(amount.match(new RegExp(NUM))[0].replace(/,/g, "")) : null;
  return { state: "known", label, usd };
}

// A trained service dog. The rule we have on file, from the U.S. Department of Transportation, is about U.S. airlines. For any other
// airline, or none chosen, we don't know, and one such airline on the trip is enough to say so.
export function serviceDogFee(airlines) {
  const names = (airlines || []).filter(Boolean);
  return names.length && names.every((n) => airlineCountry(n) === "US") ? NONE : UNKNOWN;
}

// ── The order of the airline comparison ────────────────────────────────────────────────────
// a: { name, key, easy, steps, feeState, feeUsd }
const tier = (a) => (a.key === "no" ? 4 : a.key === "check" ? 3 : a.easy ? 0 : a.key === "go" ? 1 : 2);
const usd = (a) => (Number.isFinite(a.feeUsd) ? a.feeUsd : Infinity);
export function sortAirlines(list) {
  const by = (x, y) => (x === y ? 0 : x < y ? -1 : 1);
  return [...(list || [])].sort((x, y) => tier(x) - tier(y) || by(usd(x), usd(y)) || (x.steps || 99) - (y.steps || 99) || x.name.localeCompare(y.name));
}
// Says how the list is ordered only when the list really shows it. "" when there is nothing true to say.
export function orderNote(list) {
  const can = (list || []).filter((a) => tier(a) < 3);
  const ease = new Set(can.map(tier)).size > 1;
  const ranked = can.filter((a) => Number.isFinite(a.feeUsd));
  const fee = new Set(ranked.map((a) => a.feeUsd)).size > 1 && !can.some((a) => a.feeState === "known" && !Number.isFinite(a.feeUsd));
  const lowest = ranked.length < can.length ? "lowest known fee" : "lowest fee";
  if (ease && fee) return `Easiest first, then ${lowest}.`;
  if (fee) return `${lowest[0].toUpperCase()}${lowest.slice(1)} first.`;
  return ease ? "Easiest first." : "";
}
