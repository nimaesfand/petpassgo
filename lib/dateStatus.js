// One definition of "what state is this date in", shared by the Overview, the Records tab and the Passport summaries,
// so they can never disagree. Pure: no network, no React, no clock.
//   "missing"  nothing is there
//   "invalid"  something is there that is not a real calendar day ("2026-02-31", "soon")
//   "ok"       a real calendar day
const day = (v) => String(v ?? "").slice(0, 10);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// A real calendar day as "YYYY-MM-DD", or null.
export function validISO(v) {
  const s = day(v);
  if (!ISO.test(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? s : null;
}

export function dateState(v) {
  if (v === null || v === undefined || String(v).trim() === "") return "missing";
  return validISO(v) ? "ok" : "invalid";
}

export function daysUntil(iso, today) {
  const a = validISO(iso), b = validISO(today);
  if (!a || !b) return null;
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 864e5);
}

// ── Trip dates (the same answer for the Overview and Records) ──────────────────────────────────────────────────────
// state: "missing" (no departure) | "invalid" (a date that is not a real day) | "reversed" (return before departure) | "ok"
// A missing return date is NOT proof of a one-way trip: the return may never have been entered. It is reported as
// returnState "not_set" and nothing here claims more. The trip is then placed by its departure day only.
export function tripDates(trip) {
  const s = dateState(trip?.travel_date);
  const r = dateState(trip?.return_date);
  if (s === "missing") return { state: "missing" };
  if (s === "invalid" || r === "invalid") return { state: "invalid" };
  const start = validISO(trip.travel_date);
  const end = r === "ok" ? validISO(trip.return_date) : start;
  if (end < start) return { state: "reversed", start, end };
  return { state: "ok", start, end, hasReturn: r === "ok", returnState: r === "ok" ? "set" : "not_set" };
}

export function tripReason(state) {
  return { missing: "its dates aren't set", invalid: "a date needs checking", reversed: "the return date is before departure" }[state] || "its dates need checking";
}
