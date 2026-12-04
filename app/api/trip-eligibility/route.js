import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/paidUser";
import { tripEligibility } from "../../../lib/tripEligibility";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// My Trips asks the same server check as checkout (B1.1; tests 1-3):
// "included" trips show "Included in Pet Vault" and never a $14.99 button.
export async function GET(req) {
  try {
    const { user, sb } = await requireUser(req);
    if (!user || !sb) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const tripId = new URL(req.url).searchParams.get("trip_id");
    if (!/^[0-9a-f-]{36}$/i.test(String(tripId || ""))) return NextResponse.json({ error: "Missing trip." }, { status: 400 });
    const { data: trip } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", user.id).maybeSingle();
    if (!trip) return NextResponse.json({ error: "Trip not found." }, { status: 404 });
    const e = await tripEligibility(sb, trip);
    return NextResponse.json({ included: e.included, past: e.past, unknown: e.unknown });
  } catch (err) {
    console.error("trip_eligibility", err?.message);
    return NextResponse.json({ unknown: true }, { status: 500 });
  }
}
