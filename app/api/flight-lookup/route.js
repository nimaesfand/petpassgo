import { NextResponse } from "next/server";
import { explicitFlightDate } from "../../../lib/flightDate";
import { allowRequest, clientIp } from "../../../lib/rateLimit";
import { requireUser, userIsPaid } from "../../../lib/paidUser";
import { serviceClient as makeService } from "../../../lib/serverEmail";
import { FLIGHT_LOOKUPS_ON } from "../../../lib/flightLookupFlag";

export const dynamic = "force-dynamic";

// AviationStack flight lookup with a Supabase cache (public.flight_lookups).
// Cache every result (including no-results, briefly) to conserve the Basic quota:
//  - past / landed / cancelled flights: 24h
//  - today's live flights: 15 minutes
//  - future flights: 6 hours
//  - not found: 60 minutes
// If AVIATIONSTACK_API_KEY is missing server-side, returns { configured:false }
// with HTTP 200 so the UI can hide the feature and fall back to manual entry.

function serviceClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return makeService();
}

function normalizeFlight(raw) {
  const f = String(raw || "").toUpperCase().replace(/[\s-]/g, "");
  return /^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(f) ? f : null;
}

function ttlMs(flight, dateStr) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  if (!flight) return 60 * 60 * 1000;
  if (dateStr < today || ["landed", "cancelled", "incident", "diverted"].includes(flight.flight_status)) return 24 * 3600 * 1000;
  if (dateStr === today) return 15 * 60 * 1000;
  return 6 * 3600 * 1000;
}

function shape(d, requested) {
  if (!d) return null;
  const side = (s) => s && ({
    iata: s.iata || null, airport: s.airport || null, timezone: s.timezone || null,
    scheduled: s.scheduled || null, estimated: s.estimated || null, actual: s.actual || null,
    delay: s.delay ?? null, terminal: s.terminal || null, gate: s.gate || null, baggage: s.baggage || null,
  });
  return {
    flight_iata: d.flight?.iata || requested,
    requested_iata: requested,
    flight_number: d.flight?.number || null,
    flight_date: d.flight_date || null,
    flight_status: d.flight_status || null,
    airline: d.airline?.name || null,
    airline_iata: d.airline?.iata || null,
    departure: side(d.departure),
    arrival: side(d.arrival),
    codeshare: d.flight?.codeshared ? {
      airline_name: d.flight.codeshared.airline_name || null,
      airline_iata: d.flight.codeshared.airline_iata || null,
      flight_iata: d.flight.codeshared.flight_iata || null,
      flight_number: d.flight.codeshared.flight_number || null,
    } : null,
  };
}

export async function POST(req) {
  // Off for customers and guests until the Basic plan is active (D13, C7). No API call is made.
  if (!FLIGHT_LOOKUPS_ON) return NextResponse.json({ configured: false, found: false, flight: null });
  try {
    const body = await req.json().catch(() => ({}));
    const flight = normalizeFlight(body.flight);
    const date = explicitFlightDate(body.date);
    if (!flight) return NextResponse.json({ configured: true, found: false, error: "Enter a flight number like UA1234." }, { status: 400 });
    if (!date) return NextResponse.json({ configured: true, found: false, error: "Pick the flight date first. We won't assume today or set your travel date for you." }, { status: 400 });

    const { user, sb: authSb } = await requireUser(req);
    const paid = !!(user && authSb && (await userIsPaid(authSb, user.id)));
    const sb = paid ? authSb : serviceClient();
    if (!sb) return NextResponse.json({ configured: true, found: false, error: "Flight lookup is unavailable right now. You can enter your trip manually." });
    const ip = clientIp(req);
    // Paid customers get generous limits. Visitors on the trip check get a few lookups,
    // and all visitors together share a daily cap so ad traffic can't drain the API plan.
    const checks = paid
      ? [allowRequest(sb, `flight_lookup:user:${user.id}`, 20, 600), allowRequest(sb, `flight_lookup:ip:${ip}`, 40, 600)]
      : [allowRequest(sb, `flight_lookup:guest:${ip}`, 5, 600), allowRequest(sb, `flight_lookup:guest_day:${ip}`, 12, 86400)];
    const oks = await Promise.all(checks);
    if (oks.some((ok) => !ok)) {
      return NextResponse.json({ configured: true, found: false, error: "Too many flight lookups. Enter your trip below instead." }, { status: 429 });
    }

    // 1) Cache first — a fresh hit never spends API quota.
    if (sb) {
      const { data: hit } = await sb.from("flight_lookups").select("found,payload,fetched_at,expires_at").eq("flight_iata", flight).eq("flight_date", date).maybeSingle();
      if (hit && new Date(hit.expires_at) > new Date()) {
        return NextResponse.json({ configured: true, found: !!hit.found, flight: hit.payload || null, cached: true, fetched_at: hit.fetched_at });
      }
    }

    const key = process.env.AVIATIONSTACK_API_KEY;
    if (!key) return NextResponse.json({ configured: false, found: false, flight: null });
    if (!paid && !(await allowRequest(sb, "flight_lookup:guest_all", 40, 86400))) {
      return NextResponse.json({ configured: true, found: false, error: "Flight lookup is busy right now. Enter your trip below instead." });
    }

    // 2) Live call. Prefer an exact flight.iata match (AviationStack also returns codeshares).
    const url = `https://api.aviationstack.com/v1/flights?access_key=${encodeURIComponent(key)}&flight_iata=${encodeURIComponent(flight)}&flight_date=${encodeURIComponent(date)}&limit=10`;
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) return NextResponse.json({ configured: true, found: false, flight: null, error: "Flight lookup is unavailable right now. You can enter your trip manually." });
    const rows = Array.isArray(j.data) ? j.data : [];
    const pick = rows.find((d) => (d.flight?.iata || "").toUpperCase() === flight) || rows[0] || null;
    const shaped = shape(pick, flight);
    const fetchedAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + ttlMs(shaped, date)).toISOString();

    // 3) Cache every lookup (service-role write; never blocks the response on failure).
    if (sb) {
      await sb.from("flight_lookups").upsert(
        { flight_iata: flight, flight_date: date, found: !!shaped, payload: shaped, fetched_at: fetchedAt, expires_at: expiresAt },
        { onConflict: "flight_iata,flight_date" }
      );
    }

    if (paid && body.trip_id && shaped && sb) {
      await sb.from("trips").update({ flight_number: flight, flight_snapshot: shaped, flight_checked_at: fetchedAt }).eq("id", body.trip_id).eq("user_id", user.id).eq("paid", true);
    }

    return NextResponse.json({ configured: true, found: !!shaped, flight: shaped, cached: false, fetched_at: fetchedAt });
  } catch {
    return NextResponse.json({ configured: true, found: false, flight: null, error: "Flight lookup is unavailable right now. You can enter your trip manually." });
  }
}
