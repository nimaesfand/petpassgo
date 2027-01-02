import { NextResponse } from "next/server";
import { stripe, serviceClient } from "@/lib/stripeServer";
import { doNow, eventTask, EVENTS } from "@/lib/paymentTasks";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET, key = process.env.STRIPE_SECRET_KEY || "";
  if (!secret || !key) { console.error("stripe webhook not configured"); return NextResponse.json({ error: "Not configured" }, { status: 503 }); } // nothing is processed without the secret
  const raw = await req.text();
  let event;
  try { event = stripe().webhooks.constructEvent(raw, req.headers.get("stripe-signature"), secret); } catch { return NextResponse.json({ error: "Bad signature" }, { status: 400 }); }
  if (event.livemode !== key.includes("_live_")) return NextResponse.json({ error: "Wrong mode" }, { status: 400 }); // a test message never touches live, or the other way round
  if (!EVENTS.includes(event.type)) return NextResponse.json({ received: true });
  const sb = serviceClient();
  try {
    // Written down first. If that fails, or the work does, Stripe is told to send it again, and our own hourly check has it too.
    const r = await doNow(sb, eventTask(event));
    if (r === "failed") return NextResponse.json({ error: "Not finished yet" }, { status: 500 });
    // The list the earlier version keeps, so going back to that version doesn't repeat this message.
    if (r === "done") { const { error } = await sb.from("stripe_events").insert({ id: event.id, event_type: event.type }); if (error && error.code !== "23505") console.error("stripe event log", error.code); }
    return NextResponse.json({ received: true });
  } catch (e) {
    console.error("stripe webhook", event.type, e?.code || e?.message);
    return NextResponse.json({ error: "Not saved" }, { status: 500 });
  }
}
