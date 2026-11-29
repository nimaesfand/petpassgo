// Server-side Supabase calls must never come from Next.js's fetch cache.
// Without this, /api/pet-photo kept handing out a signed photo link from the day before
// (expired after 5 minutes), so the public Pet ID and lost pages showed a paw instead of the photo.
export const noStoreFetch = (input, init = {}) => fetch(input, { ...init, cache: "no-store" });
export const serverClientOptions = { auth: { persistSession: false }, global: { fetch: noStoreFetch } };
