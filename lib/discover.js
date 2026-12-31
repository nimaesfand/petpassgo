// Discover: shared constants for the directory and the business pages.

export const STATES = [
  ["AL", "Alabama", ["Birmingham", "Huntsville"]], ["AK", "Alaska", ["Anchorage", "Fairbanks"]], ["AZ", "Arizona", ["Phoenix", "Tucson"]],
  ["AR", "Arkansas", ["Little Rock", "Fayetteville"]], ["CA", "California", ["Los Angeles", "San Diego"]], ["CO", "Colorado", ["Denver", "Colorado Springs"]],
  ["CT", "Connecticut", ["Hartford", "New Haven"]], ["DE", "Delaware", ["Wilmington", "Dover"]], ["DC", "District of Columbia", ["Washington"]],
  ["FL", "Florida", ["Miami", "Orlando"]], ["GA", "Georgia", ["Atlanta", "Savannah"]], ["HI", "Hawaii", ["Honolulu", "Hilo"]],
  ["ID", "Idaho", ["Boise", "Idaho Falls"]], ["IL", "Illinois", ["Chicago", "Springfield"]], ["IN", "Indiana", ["Indianapolis", "Fort Wayne"]],
  ["IA", "Iowa", ["Des Moines", "Cedar Rapids"]], ["KS", "Kansas", ["Wichita", "Overland Park"]], ["KY", "Kentucky", ["Louisville", "Lexington"]],
  ["LA", "Louisiana", ["New Orleans", "Baton Rouge"]], ["ME", "Maine", ["Portland", "Bangor"]], ["MD", "Maryland", ["Baltimore", "Frederick"]],
  ["MA", "Massachusetts", ["Boston", "Worcester"]], ["MI", "Michigan", ["Detroit", "Grand Rapids"]], ["MN", "Minnesota", ["Minneapolis", "Rochester"]],
  ["MS", "Mississippi", ["Jackson", "Gulfport"]], ["MO", "Missouri", ["Kansas City", "St. Louis"]], ["MT", "Montana", ["Billings", "Bozeman"]],
  ["NE", "Nebraska", ["Omaha", "Lincoln"]], ["NV", "Nevada", ["Las Vegas", "Reno"]], ["NH", "New Hampshire", ["Manchester", "Nashua"]],
  ["NJ", "New Jersey", ["Newark", "Jersey City"]], ["NM", "New Mexico", ["Albuquerque", "Santa Fe"]], ["NY", "New York", ["New York City", "Buffalo"]],
  ["NC", "North Carolina", ["Charlotte", "Raleigh"]], ["ND", "North Dakota", ["Fargo", "Bismarck"]], ["OH", "Ohio", ["Columbus", "Cleveland"]],
  ["OK", "Oklahoma", ["Oklahoma City", "Tulsa"]], ["OR", "Oregon", ["Portland", "Bend"]], ["PA", "Pennsylvania", ["Philadelphia", "Pittsburgh"]],
  ["RI", "Rhode Island", ["Providence", "Warwick"]], ["SC", "South Carolina", ["Charleston", "Greenville"]], ["SD", "South Dakota", ["Sioux Falls", "Rapid City"]],
  ["TN", "Tennessee", ["Nashville", "Memphis"]], ["TX", "Texas", ["Dallas", "Austin"]], ["UT", "Utah", ["Salt Lake City", "St. George"]],
  ["VT", "Vermont", ["Burlington", "Montpelier"]], ["VA", "Virginia", ["Richmond", "Virginia Beach"]], ["WA", "Washington", ["Seattle", "Spokane"]],
  ["WV", "West Virginia", ["Charleston", "Morgantown"]], ["WI", "Wisconsin", ["Milwaukee", "Madison"]], ["WY", "Wyoming", ["Cheyenne", "Casper"]],
];
export const STATE_NAME = Object.fromEntries(STATES.map(([c, n]) => [c, n]));

// Mirrors the business_categories table (the table is the source of truth; this is the offline fallback).
export const CATEGORIES = [
  { slug: "vet", name: "Veterinary & Pet Healthcare", short_name: "Vets & health", icon: "stethoscope" },
  { slug: "grooming", name: "Grooming & Personal Care", short_name: "Grooming", icon: "scissors" },
  { slug: "care", name: "Boarding & Pet Care", short_name: "Boarding & sitting", icon: "home" },
  { slug: "training", name: "Training & Behavior", short_name: "Training", icon: "award" },
  { slug: "travel", name: "Pet Travel & Pet-Friendly Places", short_name: "Pet-friendly places", icon: "plane" },
  { slug: "stores", name: "Pet Food, Products & Stores", short_name: "Food & stores", icon: "bag" },
  { slug: "rescue", name: "Adoption & Rescue", short_name: "Adoption & rescue", icon: "heart" },
  { slug: "memorial", name: "Pet Memorial Services", short_name: "Memorial", icon: "flower" },
];

// ── Founding partner offer (one definition, read by the public business page, the dashboard and /api/business-offer) ──
// Featured at $99/mo for businesses that join on or before this calendar date in Pacific Time (America/Los_Angeles).
// The offer is open through the END of this day Pacific, i.e. until 00:00 on the next Pacific day.
// This only controls what new visitors are shown. It changes no price, no billing and no business record. Existing
// founding commitments are honored by the team through each business's plan on its record; the code has no stored
// founding-rate field and nothing here claims one (see the founding-rate proposal delivered with this change).
export const FOUNDING_OFFER_LAST_DAY = "2027-03-31";
export const FOUNDING_PRICE = "$99";
export const FOUNDING_OFFER_NOTE = "Founding rate. Join by March 31, 2027 (Pacific Time) and keep $99/mo while you stay subscribed.";

// The calendar date in Pacific Time for an instant, as YYYY-MM-DD ("en-CA" prints dates in that order).
export function pacificDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function foundingOfferOpen(now = new Date()) {
  return pacificDate(now) <= FOUNDING_OFFER_LAST_DAY;
}

// The first instant (ms) that is no longer the last day in Pacific Time: 00:00 on the next Pacific day.
// Pacific midnight is 07:00 or 08:00 UTC depending on daylight time, so both are tried and checked against pacificDate.
export function offerCloseInstant() {
  const [y, m, d] = FOUNDING_OFFER_LAST_DAY.split("-").map(Number);
  for (const h of [7, 8]) {
    const t = Date.UTC(y, m - 1, d + 1, h, 0, 0);
    if (pacificDate(new Date(t)) > FOUNDING_OFFER_LAST_DAY && pacificDate(new Date(t - 1000)) <= FOUNDING_OFFER_LAST_DAY) return t;
  }
  return null;
}
export function msUntilOfferCloses(now = new Date()) {
  if (!foundingOfferOpen(now)) return null;
  const t = offerCloseInstant();
  return t === null ? null : Math.max(0, t - now.getTime());
}

// How long an open dashboard waits before asking the server again. It never trusts its own clock to decide the offer: it
// only uses it to know roughly WHEN to ask. Always at most 5 minutes, and sooner when the close is nearer than that.
export const OFFER_POLL_MS = 5 * 60 * 1000;
export function nextOfferCheckDelay(msUntilClose) {
  if (typeof msUntilClose !== "number" || !Number.isFinite(msUntilClose) || msUntilClose < 0) return OFFER_POLL_MS;
  return Math.max(1000, Math.min(OFFER_POLL_MS, msUntilClose + 1000));
}

export const PLANS = [
  {
    id: "free", name: "Free listing", price: "$0", note: "Always free",
    points: ["Your business in Discover search", "Name, category, description and pet policy", "Up to 3 photos", "Phone, website, hours and directions", "Edit your listing any time"],
  },
  {
    id: "featured", name: "Featured", price: "$149", per: "/mo", note: "",
    points: ["Everything in Free", "Shown ahead of free listings in Discover, labeled Featured and Sponsored"],
  },
  {
    id: "premium", name: "Premium", price: "$249", per: "/mo", note: "",
    points: ["Everything in Featured", "Premium partner badge"],
  },
];

// The plan list for ONE decision about the offer. While the offer is open Featured shows $99 with the $149 standard price
// beside it, so the two numbers are never mixed up. After it closes only the standard price remains.
export function plansWithOffer(open) {
  return PLANS.map((p) => (p.id === "featured" && open === true ? { ...p, price: FOUNDING_PRICE, standard: p.price, note: FOUNDING_OFFER_NOTE } : p));
}
export function plansFor(now = new Date()) {
  return plansWithOffer(foundingOfferOpen(now));
}

// One snapshot per render or request: everything that depends on the offer comes from this single object.
export function offerSnapshot(now = new Date()) {
  const open = foundingOfferOpen(now);
  return { open, at: now.getTime(), msUntilClose: msUntilOfferCloses(now), plans: plansWithOffer(open) };
}

export const CHECKED_LINE = "Details confirmed by the business, checked by PetPassGo";

export function slugify(name, city) {
  const base = `${name} ${city}`.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${base || "business"}-${Math.random().toString(36).slice(2, 6)}`;
}

export function photoUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//.test(path)) return path;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/business-photos/${path}`;
}

export function safeUrl(u) {
  const s = String(u || "").trim();
  if (!s) return "";
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try { const x = new URL(withProto); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : ""; } catch { return ""; }
}

export function telHref(p) {
  const d = String(p || "").replace(/[^\d+]/g, "");
  return d.length >= 7 ? `tel:${d}` : "";
}

export function mapsHref(b) {
  if (b.online_only || !b.city) return "";
  const q = [b.address, b.city, b.state, b.zip].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${q}`)}`;
}

// Paid placement order: Premium, then Featured, then everyone else by name. Sponsored listings are always labeled.
export function rankBusinesses(list) {
  const w = { premium: 0, featured: 1, free: 2 };
  return [...list].sort((a, b) => (w[a.plan] ?? 2) - (w[b.plan] ?? 2) || a.name.localeCompare(b.name));
}

export const PUBLIC_FIELDS = "id,slug,name,category,subcategories,tagline,description,pet_policy,address,city,state,zip,online_only,service_area,phone,website,booking_url,hours,photos,plan,confirmed_by_business_at,checked_by_petpassgo_at";
