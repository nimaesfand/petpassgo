import { NextResponse } from "next/server";
import { stripe, userFromReq, isMember, serviceClient } from "@/lib/stripeServer";
import { fulfilSession } from "@/lib/fulfil";
import { claimDraftsByEmail } from "@/lib/passportClaim";

export const dynamic = "force-dynamic";

// The page a buyer comes back to asks here whether their purchase is really on their account. The answer comes from Stripe and from
// our own records, never from the address of the page. If Stripe's message hasn't reached us yet, the purchase is added now.
// -> ready | pending (paid, not open yet) | review (paid, and a person is looking at it) | unpaid | unknown
export async function POST(req) {
  try {
    const user = await userFromReq(req);
    if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const id = String(body?.session_id || "");
    if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id)) return NextResponse.json({ state: "unknown" }, { status: 400 });
    let session;
    try { session = await stripe().checkout.sessions.retrieve(id); } catch (e) { if (e?.code === "resource_missing") return NextResponse.json({ state: "unknown" }, { status: 404 }); throw e; }
    if (session.metadata?.user_id !== user.id) return NextResponse.json({ state: "unknown" }, { status: 404 });
    if (session.status === "complete" && session.payment_status === "unpaid") return NextResponse.json({ state: "pending" });
    const sb = serviceClient();
    const r = await fulfilSession(sb, session);
    if (!r.paid) return NextResponse.json({ state: "unpaid" });
    if (r.state === "person") return NextResponse.json({ state: "review" });
    const plan = session.metadata?.plan, tripId = session.metadata?.trip_id;
    const member = await isMember(sb, user.id);
    let open = plan === "membership" || plan === "join" ? member : true;
    if (open && tripId) {
      const { data: trip, error } = await sb.from("trips").select("paid").eq("id", tripId).eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      open = !!trip?.paid;
    }
    // A passport made before paying moves in as soon as Pet Vault is open.
    const pets = member ? await claimDraftsByEmail(sb, user).catch((e) => { console.error("confirm passport", e?.message); return []; }) : [];
    return NextResponse.json({ state: open ? "ready" : "pending", pets: pets.length });
  } catch (e) {
    console.error("stripe confirm", e?.message);
    return NextResponse.json({ state: "pending" }, { status: 500 });
  }
}
