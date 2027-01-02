import { NextResponse } from "next/server";
import { serviceClient } from "@/lib/stripeServer";
import { paymentCheck } from "@/lib/paymentCheck";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Every hour (vercel.json), and whether or not reminder emails are on.
export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!process.env.STRIPE_SECRET_KEY || !process.env.SUPABASE_SERVICE_ROLE_KEY) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const out = await paymentCheck(serviceClient());
  return NextResponse.json(out, { status: Object.values(out).includes("failed") ? 500 : 200 });
}
