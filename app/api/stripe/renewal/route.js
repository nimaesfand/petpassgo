import { NextResponse } from "next/server";
import { membershipRow, serviceClient, stripe, subscriptionsFor, syncMembership, userFromReq } from "@/lib/stripeServer";
import { bankPage, renewalView, theSubscription } from "@/lib/renewalView";

export const dynamic = "force-dynamic";

// For the signed-in person's own Billing tab. GET: what comes next. POST: the address of Stripe's page where they confirm the payment their bank asks
// about. The invoice is found from the person, never taken from the request. Neither charges anything, and neither opens Pet Vault: a paid invoice does.
async function look(req) {
  const user = await userFromReq(req);
  if (!user) return { no: NextResponse.json({ error: "Please sign in." }, { status: 401 }) };
  const sb = serviceClient(), row = await membershipRow(sb, user.id), sub = theSubscription(await subscriptionsFor(sb, user.id, row));
  const latest = typeof sub?.latest_invoice === "string" ? sub.latest_invoice : sub?.latest_invoice?.id;
  const invoice = sub && latest && ["past_due", "unpaid"].includes(sub.status) ? await stripe().invoices.retrieve(latest, { expand: ["payment_intent"] }) : null;
  // Confirmed a moment ago, and Stripe's message isn't here yet: our record is worked out again, from paid invoices only.
  const changed = row?.status === "past_due" && sub?.status === "active" && (await syncMembership(sb, user.id)).row?.status === "active";
  return { invoice, view: { ...renewalView(sub, invoice), ...(changed ? { changed } : {}) } };
}

export async function GET(req) {
  try { const { no, view } = await look(req); return no || NextResponse.json(view, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) { console.error("renewal", e?.code || e?.message); return NextResponse.json({ error: "Please try again." }, { status: 503 }); }
}

export async function POST(req) {
  try {
    const { no, invoice, view } = await look(req);
    if (no) return no;
    const url = view.state === "confirm" ? bankPage(invoice) : null;
    return url ? NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "There is nothing to confirm right now." }, { status: 409 });
  } catch (e) { console.error("renewal", e?.code || e?.message); return NextResponse.json({ error: "We couldn't open the payment page. Nothing was charged. Please try again in a minute." }, { status: 503 }); }
}
