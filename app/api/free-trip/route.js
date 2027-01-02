import { NextResponse } from "next/server";
import { requireUser, vaultIsOpen } from "../../../lib/paidUser";
import { loadTripPlan, isEasyTrip } from "../../../lib/easyTrip";
import { liveTripHold } from "../../../lib/liveTripCheck";
import { whileUnchanged } from "../../../lib/tripPrint";
import { allowRequest, clientIp } from "../../../lib/rateLimit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Easy trips: the checklist comes with Pet Vault, no Travel Pass (Nima, Nov 25).
// The server checks membership and the saved trip itself; the browser's word is never trusted.
export async function POST(req) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return NextResponse.json({ error: "Start Pet Vault first." }, { status: 401 });
  if (!(await vaultIsOpen(sb, user.id))) return NextResponse.json({ error: "This checklist comes with Pet Vault.", need: "vault" }, { status: 403 });
  if (!(await allowRequest(sb, `free_trip:${user.id}:${clientIp(req)}`, 20, 3600))) return NextResponse.json({ error: "Too many tries. Try again later." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  const tripId = String(body.trip_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(tripId)) return NextResponse.json({ error: "Missing trip." }, { status: 400 });
  const { data: trip } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", user.id).maybeSingle();
  if (!trip) return NextResponse.json({ error: "Trip not found." }, { status: 404 });
  if (trip.paid) return NextResponse.json({ ok: true, trip_id: trip.id, already: true });
  // Every flight has to be covered first, the flight home included. "Easy" only ever looked at the flight out.
  const held = await liveTripHold(sb, trip, trip.checkout_key);
  if (held) return NextResponse.json({ error: held.message, reason: held.reason, held: true }, { status: 409 });
  const plan = await loadTripPlan(sb, trip);
  if (!isEasyTrip(trip, plan)) return NextResponse.json({ error: "This trip has a few harder steps, so it needs a Travel Pass.", easy: false }, { status: 409 });
  // Opened only if it is still exactly the trip that was checked.
  const { data: done, error } = await whileUnchanged(sb.from("trips").update({ paid: true, paid_at: new Date().toISOString(), free_trip: true, status: "ready" }).eq("id", trip.id).eq("user_id", user.id).eq("paid", false), trip).select("id");
  if (error) { console.error("free_trip_unlock", error.code, error.message); return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 }); }
  if (!done?.length) return NextResponse.json({ error: "This trip changed while we were checking it. Please try again." }, { status: 409 });
  return NextResponse.json({ ok: true, trip_id: trip.id });
}
