import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/stripeServer";
import { loadPaidGuestSession, resumeClaim, userIdByEmail, claimGuestCheckout } from "@/lib/guestCheckout";
import { saveMarketingConsent } from "@/lib/marketingServer";
import { claimDraftsByEmail } from "@/lib/passportClaim";

export const dynamic = "force-dynamic";

// Create the account for a paid guest checkout using the email Stripe collected (never the client's),
// then attach the purchase. The browser signs in with the returned email + the password it chose.
export async function POST(req) {
  try {
    const body = await req.json().catch(() => ({}));
    const password = String(body?.password || "");
    if (password.length < 6 || password.length > 72) return NextResponse.json({ error: "Password must be 6 to 72 characters." }, { status: 400 });
    const sb = serviceClient();
    const got = await loadPaidGuestSession(sb, body?.session_id);
    if (!got) return NextResponse.json({ error: "We couldn't find that payment." }, { status: 404 });
    const { session, row } = got;
    // claimed, exists and created mean finished and looked at. busy = someone is finishing it now. retry = not finished yet, ask again.
    const LATER = { busy: [202, { state: "busy", email: row.email }], retry: [503, { state: "retry", email: row.email, error: "Your payment is safe, but we couldn't finish just now. Please try again in a moment." }] };
    const attach = async (run) => { try { const r = await run(); return r?.busy ? { later: LATER.busy } : { r }; } catch { return { later: LATER.retry }; } };
    const answer = ([status, out]) => NextResponse.json(out, { status });
    if (row.claimed_at) { const a = await attach(() => resumeClaim(sb, row.id, session)); return a.later ? answer(a.later) : NextResponse.json({ state: "claimed", email: row.email }, { status: 409 }); }
    if (!row.email) return NextResponse.json({ error: "We couldn't read the email from your payment." }, { status: 400 });
    const hasAccount = async (uid) => {
      const a = await attach(() => claimGuestCheckout(sb, row, uid, session));
      if (a.later) return answer(a.later);
      if (body.marketing_opt_in === true) await saveMarketingConsent(sb, uid, { optIn: true, source: "signup" });
      return NextResponse.json({ state: "exists", email: row.email }, { status: 409 });
    };
    const existing = await userIdByEmail(sb, row.email);
    if (existing) return hasAccount(existing);
    const meta = { first_name: row.first_name || "", last_name: row.last_name || "", full_name: [row.first_name, row.last_name].filter(Boolean).join(" ") };
    const { data, error } = await sb.auth.admin.createUser({ email: row.email, password, email_confirm: true, user_metadata: meta });
    if (error) {
      if (error.code === "email_exists" || error.status === 422) {
        const uid = await userIdByEmail(sb, row.email);
        if (!uid) throw error;
        return hasAccount(uid);
      }
      if (error.code === "weak_password") return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
    const made = await attach(() => claimGuestCheckout(sb, row, data.user.id, session));
    if (body.marketing_opt_in === true) await saveMarketingConsent(sb, data.user.id, { optIn: true, source: "signup" });
    // The passport they paid to keep is in the account before they get there. The account page tries again if this fails.
    await claimDraftsByEmail(sb, { id: data.user.id, email: row.email }).catch((e) => console.error("welcome passport", e?.message));
    // The account is made and its password works, even when the purchase needs another moment: the next step signs in and goes on from there.
    if (made.later) return NextResponse.json({ ...made.later[1], account: true }, { status: made.later[0] });
    return NextResponse.json({ state: "created", email: row.email, plan: row.plan, trip_id: made.r.tripId || null });
  } catch (e) {
    console.error("welcome claim", e?.message);
    return NextResponse.json({ error: "Something went wrong finishing your account. Please try again or email support@petpassgo.com." }, { status: 500 });
  }
}
