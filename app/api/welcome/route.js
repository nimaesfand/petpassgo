import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/stripeServer";
import { loadPaidGuestSession, resumeClaim, userIdByEmail, claimGuestCheckout } from "@/lib/guestCheckout";

export const dynamic = "force-dynamic";

// Status for /welcome after a pay-first checkout. If the email already has an account,
// the purchase is attached to it and the buyer is asked to log in (no password set here).
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const sb = serviceClient();
    const got = await loadPaidGuestSession(sb, body?.session_id);
    if (!got) return NextResponse.json({ state: "invalid" }, { status: 404 });
    const { session, row } = got;
    const out = { email: row.email, first_name: row.first_name || "", plan: row.plan, amount_cents: session?.amount_total ?? null, currency: session?.currency || "usd" };
    // Once it is in an account this address says nothing about the buyer any more.
    // claimed or exists = finished, and looked at. busy = someone is finishing it now. retry = it couldn't be finished yet.
    const state = async (run, done) => { try { const r = await run(); return r?.busy ? "busy" : done; } catch { return "retry"; } };
    if (row.claimed_at) return NextResponse.json({ state: await state(() => resumeClaim(sb, row.id, session), "claimed") });
    const uid = await userIdByEmail(sb, row.email);
    if (uid) return NextResponse.json({ ...out, state: await state(() => claimGuestCheckout(sb, row, uid, session), "exists") });
    return NextResponse.json({ ...out, state: "new" });
  } catch (e) {
    console.error("welcome", e?.message);
    return NextResponse.json({ state: "error" }, { status: 500 });
  }
}
