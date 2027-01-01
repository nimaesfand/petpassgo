// Server only: loads the rules a trip's flights need. Every airline and both kinds of route are asked for, and any failure is
// null ("couldn't load"), which the sale guard treats as a hold. An empty list is a real answer: no rules found.
import { airlinesNeeded } from "./saleGuard.js";
import { requirementQueryTypes } from "./segments.js";

export async function loadGuardRows(sb, trip) {
  const airlines = airlinesNeeded(trip);
  if (!airlines.length) return [];
  try {
    const { data, error } = await sb.from("airline_requirements")
      .select("id,airline,animal_type,role,trip_type,category,title,description,destination_match,source_url,verified_at")
      .in("airline", airlines).in("animal_type", [trip.animal_type || "Dog", "Any"]).in("role", [trip.role || "Pet", "Any"]);
    return error || !Array.isArray(data) ? null : data;
  } catch { return null; }
}

// The full instructions for a saved trip: the same rows a paid pass reads through get_trip_requirements. null = couldn't load.
export async function loadInstructionRows(sb, trip) {
  const airlines = airlinesNeeded(trip);
  if (!airlines.length) return null;
  try {
    const { data, error } = await sb.from("airline_requirements").select("*")
      .in("airline", [...new Set([...airlines, "Any"])]).in("animal_type", [trip.animal_type || "Dog", "Any"]).in("role", [trip.role || "Pet", "Any"]).in("trip_type", requirementQueryTypes(trip));
    return error || !Array.isArray(data) ? null : data;
  } catch { return null; }
}
