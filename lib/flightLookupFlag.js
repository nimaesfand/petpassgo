// Flight lookups are off until the AviationStack Basic plan is active and tested (D13; test 13a).
// The Free key can't do dated lookups, so every customer and guest lookup failed. Trips use
// manual entry meanwhile. Nima turns it on by setting NEXT_PUBLIC_FLIGHT_LOOKUPS=on in Vercel.
export const FLIGHT_LOOKUPS_ON = process.env.NEXT_PUBLIC_FLIGHT_LOOKUPS === "on";
