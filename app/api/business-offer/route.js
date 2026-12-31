import { NextResponse } from "next/server";
import { offerSnapshot } from "../../../lib/discover";

// The founding offer is decided HERE, on the server, in Pacific Time. The business dashboard asks this route instead of
// using the visitor's own clock. It reads nothing private, writes nothing, and is never cached.
export const dynamic = "force-dynamic";

export async function GET() {
  const { open, msUntilClose } = offerSnapshot(new Date());
  return NextResponse.json({ open, msUntilClose }, { headers: { "Cache-Control": "no-store" } });
}
