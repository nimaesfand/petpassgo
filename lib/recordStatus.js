// Plain date checks for the Records tab and trip cards. No network, no state, so they are easy to test.
// Dates are "YYYY-MM-DD" strings, compared as text. "today" is passed in (use the local or Pacific day, not UTC).

const day = (v) => String(v || "").slice(0, 10);

export function fmtDay(d) {
  const s = day(d);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const [y, m, dd] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function addDaysISO(iso, n) {
  const [y, m, d] = day(iso).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const isRabies = (r) => /rabies/i.test(r?.name || "");
const vaccines = (rows) => (rows || []).filter((r) => r && r.kind === "vaccine" && day(r.expires_on));

// Summary for the one-line status at the top of Records.
export function summarizeVaccines(rows, today, soonDays = 30) {
  const vax = vaccines(rows);
  const limit = addDaysISO(today, soonDays);
  const expired = vax.filter((r) => day(r.expires_on) < today);
  const soon = vax.filter((r) => day(r.expires_on) >= today && day(r.expires_on) <= limit);
  const rabies = vax.filter(isRabies).map((r) => day(r.expires_on)).sort().pop() || null;
  return { total: vax.length, expired, soon, rabies };
}

// Vaccines that run out before a trip ends. The last day of a trip is its return date, or its travel date when there is no return.
// Rabies is listed first. A vaccine that expires ON the last day is still valid that day, so it is not flagged.
export function tripConflicts(rows, trip, today) {
  const end = day(trip?.return_date) || day(trip?.travel_date);
  if (!end || end < today) return [];
  return vaccines(rows)
    .filter((r) => day(r.expires_on) < end)
    .map((r) => ({ name: r.name, expires_on: day(r.expires_on), end, rabies: isRabies(r), alreadyExpired: day(r.expires_on) < today }))
    .sort((a, b) => (b.rabies - a.rabies) || a.expires_on.localeCompare(b.expires_on));
}

// One calm sentence per conflict. Never says "approved" or "valid for entry": rules differ by destination.
export function conflictText(c, trip) {
  const ends = trip?.return_date ? `your return on ${fmtDay(c.end)}` : `your trip on ${fmtDay(c.end)}`;
  return c.alreadyExpired
    ? `${c.name} expired ${fmtDay(c.expires_on)}, before ${ends}. Check with your vet before you go.`
    : `${c.name} expires ${fmtDay(c.expires_on)}, before ${ends}. Check with your vet before you go.`;
}
