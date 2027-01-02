// A birthday is kept exactly as well as it is known. A full date goes in date_of_birth. A year, or a month and year, goes in birth_known
// ("2021", "2021-04") and is shown like that. A day or month nobody entered is never made up. Pure: no network, no browser.
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = MONTHS.map((m) => m.slice(0, 3)), two = (n) => String(n).padStart(2, "0");
const thisMonth = (now) => `${now.getFullYear()}-${two(now.getMonth() + 1)}`;

// What someone picked -> { known } (may be "") or { error }. Both lists empty is fine: not everyone knows.
export function pickedBirth({ year, month }, now = new Date()) {
  if (!year && !month) return { known: "" };
  if (!year) return { error: "Pick the year too, or tap \u201cI\u2019m not sure.\u201d" };
  const m = month ? MONTHS.indexOf(month) + 1 : 0, known = m ? `${year}-${two(m)}` : String(year);
  return knownBirth(known, now) ? { known } : { error: "That\u2019s in the future. Please check the month and year." };
}

// A year or a month and year that can be true, or "".
export function knownBirth(v, now = new Date()) {
  const s = String(v || ""), m = /^((?:19|20)\d{2})(?:-(0[1-9]|1[0-2]))?$/.exec(s);
  return m && (m[2] ? s <= thisMonth(now) : Number(m[1]) <= now.getFullYear()) ? s : "";
}

// Passports saved before this was fixed hold a made-up 15th, and a made-up June when only the year was known. Only what is certain is kept.
export function fromMadeUpDate(v, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-15$/.exec(String(v || ""));
  return m ? knownBirth(m[2] === "06" ? m[1] : `${m[1]}-${m[2]}`, now) : "";
}

// A real full date that isn't in the future, or "". today: the person's own day, YYYY-MM-DD.
export function fullBirth(v, today) {
  const s = String(v || "").slice(0, 10), d = new Date(`${s}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s <= today ? s : "";
}
export const localDay = (now = new Date()) => `${thisMonth(now)}-${two(now.getDate())}`;

export function knownText(v) { const m = /^(\d{4})(?:-(\d{2}))?$/.exec(String(v || "")); return m ? (m[2] ? `${SHORT[Number(m[2]) - 1]} ${m[1]}` : m[1]) : ""; }

// How a pet's birthday is shown. full: how a complete date is written there.
export const bornText = (pet, full) => (pet?.date_of_birth ? full(pet.date_of_birth) : knownText(pet?.birth_known));
