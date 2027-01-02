// What an airline charges to bring this animal, read once and shown the same way in the airline comparison and in the trip result.
// Three answers, never mixed up: "none" (we know there is no fee), "known" (we have an amount), "unknown" (we say so).
// Pure: no network.
import { airlineCountry } from "./airlines.js";

export const NO_FEE = "No airline pet fee";
export const CONFIRM_FEE = "Confirm when booking";
const UNKNOWN = { state: "unknown", label: CONFIRM_FEE, usd: null };
const NONE = { state: "none", label: NO_FEE, usd: 0 };

const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const CUR = "(?:USD|CAD|MXN)";
const TO = String.raw`\s*(?:-|–|—|/|\bto\b|\bor\b|\band\b|\bup to\b)\s*`;
const AMOUNT = String.raw`(?:(?:US)?\$\s?${NUM}|\b${CUR}\s?${NUM}|\b${NUM}(?:${TO}${NUM})?\s?${CUR}\b)`;
const MONEY = new RegExp(AMOUNT, "i");
// Two numbers joined as one price: "$0–$150", "$50 to $60", "$95 or $150", "0-150 USD". It is never one known amount.
const RANGE = new RegExp(String.raw`(?:(?:US)?\$\s?|\b${CUR}\s?|\b)${NUM}${TO}(?:(?:US)?\$\s?|${CUR}\s?)?${NUM}`, "i");
// The price itself, whole range included, for a title that is too long to show.
const PHRASE = new RegExp(String.raw`(?:(?:up to|from|starting at|between)\s+)?${AMOUNT}(?:${TO}(?:(?:US)?\$\s?|${CUR}\s?)?${NUM})?(?:\s?${CUR}\b)?(?:\s+(?:each way|one way|per segment|per flight|round trip))?`, "i");
const ZERO = new RegExp(String.raw`^(?:(?:US)?\$\s?0(?:\.0+)?(?![\d.,]*\d)|${CUR}\s?0(?:\.0+)?(?![\d.,]*\d)|0(?:\.0+)?\s?${CUR}\b|no (?:airline )?(?:cabin )?(?:pet )?(?:fee|charge)\b(?! (?:listed|published|shown|found|amount)))`, "i");
const amounts = (t) => (t.match(new RegExp(AMOUNT, "gi")) || []).map((text) => ({ text, value: Number(text.match(new RegExp(NUM, "g")).at(-1).replace(/,/g, "")) }));

// text: a fee title from the airline rules, such as "$125 each way ($35 between Hawaiian Islands)".
export function readFee(text) {
  const whole = String(text ?? "").replace(/^\s*(?:cabin pet fee|pet on board|in-cabin pet fee|international in-cabin pet fee|pet fare|pet fee):\s*/i, "").replace(/\s+/g, " ").trim();
  const t = whole.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return UNKNOWN;
  if (ZERO.test(t)) {
    // Zero is only "no fee" when nothing else is charged. "$0 to $150" keeps its range, and "$0 for one pet, $150 for two" keeps both.
    const other = amounts(whole).filter((a) => a.value > 0).sort((a, b) => b.value - a.value)[0];
    const range = t.search(RANGE) === 0 ? t.match(PHRASE)?.[0]?.trim() : null;
    if (!other && !range) return NONE;
    return { state: "known", label: whole.length <= 34 ? whole : range || `$0 to ${other.text}`, usd: null };
  }
  const amount = t.match(PHRASE)?.[0]?.trim();
  if (!amount) return UNKNOWN; // a phone number or a sentence without an amount is not a fee
  const clause = t.split(/\s*(?:,(?!\d)|;|\s—\s(?!\s*(?:US)?\$?\d)|\s-\scharged)\s*/)[0];
  const label = clause.length <= 34 && MONEY.test(clause) ? clause : amount;
  // Only one plain U.S. dollar amount can be ranked against others.
  const plain = !/\b(?:CAD|MXN)\b|\bCA\/|C\$|up to|from|starting at|round trip/i.test(clause) && !RANGE.test(clause) && !RANGE.test(amount);
  return { state: "known", label, usd: plain ? Number(amount.match(new RegExp(NUM))[0].replace(/,/g, "")) : null };
}

// A trained service dog. "No fee" is shown for U.S. airlines because that is what the note we have on file says and what we checked.
// That is a limit of our evidence, not of the law: the U.S. Department of Transportation's air access guidance also covers foreign
// airlines' flights to and from the United States. Until we record a checked source for another airline, we say the fee needs
// confirming, and one such airline on the trip is enough.
export function serviceDogFee(airlines) {
  const names = (airlines || []).filter(Boolean);
  return names.length && names.every((n) => airlineCountry(n) === "US") ? NONE : UNKNOWN;
}

// ── The order of the airline comparison ────────────────────────────────────────────────────
// a: { name, key, easy, steps, feeState, feeUsd }
const tier = (a) => (a.key === "no" ? 4 : a.key === "check" ? 3 : a.easy ? 0 : a.key === "go" || a.key === "takes" ? 1 : 2);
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
