import { NextResponse } from "next/server";
import { stripe, userFromReq, siteUrl, serviceClient } from "@/lib/stripeServer";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("stripe route", e?.message);
    return NextResponse.json({ error: "Billing isn't available right now. Please try again in a little while. To cancel or get a receipt sooner, email support@petpassgo.com." }, { status: 503 });
  }
}

async function handle(req) {
  const user = await userFromReq(req);
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const { data, error } = await serviceClient().from("stripe_customers").select("customer_id").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  if (!data?.customer_id) return NextResponse.json({ error: "No billing account yet." }, { status: 404 });
  const s = await stripe().billingPortal.sessions.create({ customer: data.customer_id, return_url: `${siteUrl(req)}/account` });
  return NextResponse.json({ url: s.url });
}
