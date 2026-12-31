import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { noStoreFetch } from "./noStoreFetch";
import { serviceClient } from "./serverEmail";

// Production reads the full airline table with the service role. Local previews
// can fall back to the public trip RPC when that key is not set.
export function rulesClient() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return serviceClient();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false }, global: { fetch: noStoreFetch } });
}

export async function loadAirlineRequirementRows({ airlines, animal, role, tripTypes, secondAirline = null }) {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const { data, error } = await serviceClient().from("airline_requirements").select("*")
      .in("airline", airlines).in("animal_type", [animal, "Any"]).in("role", [role, "Any"]).in("trip_type", tripTypes);
    if (error) return [];
    return data || [];
  }
  // Local screenshot/dev only: a JSON export of airline_requirements, never used in production.
  if (process.env.NODE_ENV !== "production" && process.env.PPG_LOCAL_RULES_JSON) {
    try {
      const rows = JSON.parse(readFileSync(process.env.PPG_LOCAL_RULES_JSON, "utf8"));
      return (Array.isArray(rows) ? rows : []).filter((r) =>
        airlines.includes(r.airline) &&
        [animal, "Any"].includes(r.animal_type) &&
        [role, "Any"].includes(r.role) &&
        tripTypes.includes(r.trip_type)
      );
    } catch {
      return [];
    }
  }
  const sb = rulesClient();
  if (!sb) return [];
  const names = airlines.filter((n) => n && n !== "Any");
  const rows = [];
  for (const airline of names) {
    const { data } = await sb.rpc("trip_verdict_preview", {
      p_airline: airline,
      p_animal: animal,
      p_role: role,
      p_trip_types: tripTypes,
      p_second_airline: secondAirline,
    });
    if (Array.isArray(data)) rows.push(...data);
  }
  const seen = new Set();
  const unique = [];
  for (const row of rows) {
    const key = row.id || `${row.airline}|${row.category}|${row.title}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  rows.length = 0;
  rows.push(...unique);
  // Preview RPC rows omit source fields. In local development only, stamp them
  // so step names can still build for screenshots. Production always has the service role.
  if (process.env.NODE_ENV === "production") return rows;
  return rows.map((r) => ({
    ...r,
    source_url: r.source_url || "https://www.petpassgo.com",
    verified_at: r.verified_at || "2026-12-01",
    animal_type: r.animal_type || animal,
    role: r.role || role,
    trip_type: r.trip_type || tripTypes[0],
  }));
}
