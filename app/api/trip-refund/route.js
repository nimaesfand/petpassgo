import { NextResponse } from "next/server";
import { requireUser } from "../../../lib/paidUser";
import { allowRequest, clientIp } from "../../../lib/rateLimit";
import { refundStatus, refundTripPass } from "../../../lib/moneyServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Self-serve Travel Pass refund (B1.5, C2, C5, D2; tests 11, 12, 12a).
// Full refund before the travel date while no Travel Pass-specific preparation has started.
// After that: non-refundable, no partial refund or credit. The server decides, never the browser.
async function loadTrip(req, tripId) {
  const { user, sb } = await requireUser(req);
  if (!user || !sb) return { res: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  if (!/^[0-9a-f-]{36}$/i.test(String(tripId || ""))) return { res: NextResponse.json({ error: "Missing trip." }, { status: 400 }) };
  const { data: trip } = await sb.from("trips").select("*").eq("id", tripId).eq("user_id", user.id).maybeSingle();
  if (!trip) return { res: NextResponse.json({ error: "Trip not found." }, { status: 404 }) };
  return { user, sb, trip };
}

export async function GET(req) {
  try {
    const { res, sb, trip } = await loadTrip(req, new URL(req.url).searchParams.get("trip_id"));
    if (res) return res;
    const st = await refundStatus(sb, trip);
    return NextResponse.json({ ...st, refunded_at: trip.refunded_at || null });
  } catch (e) {
    console.error("trip_refund_get", e?.message);
    return NextResponse.json({ error: "Couldn't check this trip right now." }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const { res, user, sb, trip } = await loadTrip(req, body.trip_id);
    if (res) return res;
    if (!(await allowRequest(sb, `trip_refund:${user.id}:${clientIp(req)}`, 5, 3600))) return NextResponse.json({ error: "Too many tries. Try again later." }, { status: 429 });
    const st = await refundStatus(sb, trip);
    if (!st.refundable) {
      const error = st.why === "prep_started" ? "This Travel Pass can't be refunded: preparation for this trip has started."
        : st.why === "departed" ? "Refunds are available until the day before your travel date."
        : st.why === "refunded" ? "This Travel Pass was already refunded." : "This trip has no Travel Pass to refund.";
      return NextResponse.json({ error, ...st }, { status: 409 });
    }
    const r = await refundTripPass(sb, trip, user.id);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 });
    return NextResponse.json({ ok: true, amount_cents: r.amount });
  } catch (e) {
    console.error("trip_refund", e?.message);
    return NextResponse.json({ error: "The refund didn't go through. Please try again, or email support@petpassgo.com." }, { status: 500 });
  }
}
