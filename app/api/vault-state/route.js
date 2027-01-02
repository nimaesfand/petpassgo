import { NextResponse } from "next/server";
import { membershipRow, serviceClient, userFromReq } from "@/lib/stripeServer";
import { rowIsActive } from "@/lib/billingRules";

export const dynamic = "force-dynamic";

// For the signed-in person's own Billing tab: is Pet Vault open, or is its renewal still on the way? It never opens anything.
export async function GET(req) {
  try {
    const user = await userFromReq(req);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const row = await membershipRow(serviceClient(), user.id);
    return NextResponse.json({ state: rowIsActive(row) ? "open" : row?.status === "active" && row.stripe_subscription_id ? "renewing" : "closed" });
  } catch (e) {
    console.error("vault state", e?.message);
    return NextResponse.json({ error: "Please try again." }, { status: 503 });
  }
}
